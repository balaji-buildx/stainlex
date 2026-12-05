import type { IMethodStreamingConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { SpecPointerService } from '@stainlex/openapi';

import { toResponseKind } from '../constants/media-type-encoding.constant.js';
import { isPureUnion } from '../constants/schema-shape.constant.js';
import { ResponseKind } from '../enums/response-kind.enum.js';
import { SchemaDirection } from '../enums/schema-direction.enum.js';
import { StreamFormat } from '../enums/stream-format.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { IMethodStreamingModel } from '../interfaces/i-method-streaming-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { IStreamedBody } from '../interfaces/i-streamed-body.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { TargetAttributeService } from './target-attribute.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The response kinds a streamed media type reads as, with a `streaming` block. */
const streamedKinds: ReadonlyMap<ResponseKind, StreamFormat> = new Map([
  [ResponseKind.sse, StreamFormat.sse],
  [ResponseKind.jsonl, StreamFormat.jsonl],
]);

/** The format each block `type` names. */
const formatsByType: Readonly<Record<NonNullable<IMethodStreamingConfig['type']>, StreamFormat>> = {
  sse: StreamFormat.sse,
  jsonl: StreamFormat.jsonl,
};

/**
 * Models how each method streams (F14): its `streaming` block, or a JSON Lines success response
 * without one (MB-1).
 *
 * @remarks
 * - `type` is the block's; else the format of the success response's first streamed media type in
 *   spec order (`text/event-stream` is `sse`, a JSON Lines type `jsonl`); else `sse` (F14).
 * - `param_discriminator` is required by the config schema; `null` means the method always streams.
 * - `params_type_name` is the base of the split params types, kept as written (UNCONFIRMED: whether
 *   Stainless re-cases it). A dual-mode method without it takes its params type name and raises
 *   `Streaming/CannotInferParamsName` (Note), as F14 writes it; an always-streaming method has no
 *   split types, so raises nothing (stainlex's reading, UNCONFIRMED).
 * - Params that are a union are `Streaming/UnsupportedParamsStructure` (Error), and the method is
 *   left out (F14).
 * - `stream_event_model` names a declared model of the method's own resource as `resources.*.models`
 *   links do (`<resource>.<model>`, aliases excluded); one that names none there is `Model/NotFound`
 *   (Error), and the events are typed as without it: by the streamed media type's schema, else the
 *   chosen one's. The event type's name and the split params names are claimed by the method
 *   binding, which owns the name claims (`MethodTypeNamingService`).
 * - `skip` lists the targets that get no streaming for the method.
 */
export class StreamingModelService {
  /**
   * @param typeReferenceService - resolves the params schema and types the events.
   * @param keyPathService - locates the findings at the method's `streaming` keys.
   * @param specPointerService - reads the pointer of a streamed media type's schema.
   * @param targetAttributeService - reads `skip` into excluded targets (D47).
   */
  constructor(
    private readonly typeReferenceService: TypeReferenceService,
    private readonly keyPathService: KeyPathService,
    private readonly specPointerService: SpecPointerService,
    private readonly targetAttributeService: TargetAttributeService,
  ) {}

  /**
   * Checks a streaming method's params before it is bound.
   *
   * @param source - the method, whose `streaming` block decides whether it streams.
   * @param endpoint - its endpoint, whose request body is its params.
   * @param context - the build context, whose collector receives the finding.
   * @returns `false`, after `Streaming/UnsupportedParamsStructure`, when the method has a block and
   *   its request body is a union: the method is left out.
   */
  checkParams(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): boolean {
    const schema = endpoint.requestBody?.schema ?? null;
    if (source.declaration.streaming === undefined || schema === null) {
      return true;
    }
    const resolved = this.typeReferenceService.resolveSchema(schema, context);
    if (resolved === null || !isPureUnion(resolved)) {
      return true;
    }
    context.collector.add({
      code: 'Streaming/UnsupportedParamsStructure',
      severity: DiagnosticSeverity.error,
      message: `${this.formatStreamingKey(source, [])} streams a method whose params are a union, which is unsupported, so the method is not generated.`,
      location: this.locateStreamingKey(source, [], context),
      target: null,
      fix: 'Give the request body one object schema, or remove the streaming block.',
    });
    return false;
  }

  /**
   * Models how a bound method streams.
   *
   * @param source - the method, with its `streaming` block.
   * @param endpoint - its endpoint, whose success response holds the event schema.
   * @param paramsTypeName - its params type name, the base name `params_type_name` replaces.
   * @param context - the build context: the declared models by link and the collector.
   * @returns the streaming model; `null` for a method with no block whose success response is not
   *   JSON Lines.
   */
  buildMethodStreaming(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    paramsTypeName: string | null,
    context: ISdkModelBuildContext,
  ): IMethodStreamingModel | null {
    const block = source.declaration.streaming;
    if (block === undefined) {
      return this.buildUnconfiguredStream(endpoint, context);
    }
    const streamedBody = this.findStreamedBody(endpoint);
    return {
      isConfigured: true,
      format:
        (block.type === undefined ? undefined : formatsByType[block.type]) ??
        streamedBody?.format ??
        StreamFormat.sse,
      paramDiscriminator: block.param_discriminator,
      paramsBaseName: this.resolveParamsBaseName(source, block, paramsTypeName, context),
      eventType:
        this.resolveEventModel(source, block, context) ??
        this.buildEventType(endpoint, streamedBody, context),
      eventTypeName: null,
      excludedTargets: this.targetAttributeService.resolveExcludedTargets(
        { skip: block.skip },
        [],
        () => undefined,
      ),
    };
  }

  /**
   * Models a `text/event-stream` success response of a method with no `streaming` block as the
   * stream it is, always streaming, beside the binary response MB-2 makes of it for every writer
   * (`IMethodModel.unconfiguredEventStream`, task 639). Only an event schema that is a `$ref` to a
   * declared model or a plain `string` is typed, which builds no new type and reports nothing; any
   * other is not modelled.
   *
   * @param source - the method, with its `streaming` block, if any.
   * @param endpoint - its endpoint, whose success response holds the event schema.
   * @param context - the build context: the declared models by link.
   * @returns the stream, or `null` for a configured stream, another response, or an event schema
   *   of another shape.
   */
  buildUnconfiguredEventStream(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodStreamingModel | null {
    const mediaType = endpoint.successResponse?.mediaType ?? null;
    const isEventStream =
      source.declaration.streaming === undefined &&
      toResponseKind(mediaType, true) === ResponseKind.sse;
    if (!isEventStream || !this.isPlainEventSchema(endpoint, context)) {
      return null;
    }
    return {
      isConfigured: false,
      format: StreamFormat.sse,
      paramDiscriminator: null,
      paramsBaseName: null,
      eventType: this.buildEventType(endpoint, null, context),
      eventTypeName: null,
      excludedTargets: [],
    };
  }

  /** Whether a success response's schema is a `$ref` to a declared model or a plain `string`. */
  private isPlainEventSchema(endpoint: IEndpoint, context: ISdkModelBuildContext): boolean {
    const schema = endpoint.successResponse?.schema ?? null;
    if (schema?.$ref !== undefined) {
      return context.modelNamesByReference.has(schema.$ref);
    }
    return schema?.type === 'string' && schema.format === undefined;
  }

  /**
   * Models a JSON Lines success response of a method with no `streaming` block (MB-1): always
   * streaming, typed by the response schema, with no split params.
   */
  private buildUnconfiguredStream(
    endpoint: IEndpoint,
    context: ISdkModelBuildContext,
  ): IMethodStreamingModel | null {
    const mediaType = endpoint.successResponse?.mediaType ?? null;
    if (toResponseKind(mediaType, false) !== ResponseKind.jsonl) {
      return null;
    }
    return {
      isConfigured: false,
      format: StreamFormat.jsonl,
      paramDiscriminator: null,
      paramsBaseName: null,
      eventType: this.buildEventType(endpoint, null, context),
      eventTypeName: null,
      excludedTargets: [],
    };
  }

  /**
   * Finds the success response's first streamed media type, in spec order, with its format.
   *
   * @returns the media type and format, or `null` when the response streams none.
   */
  private findStreamedBody(endpoint: IEndpoint): IStreamedBody | null {
    const mediaTypes = endpoint.successResponse?.mediaTypes ?? [];
    for (const { mediaType } of mediaTypes) {
      const format = streamedKinds.get(toResponseKind(mediaType, true));
      if (format !== undefined) {
        return { mediaType, format };
      }
    }
    return null;
  }

  /**
   * Types each event from the spec: the streamed media type's schema, else the chosen media type's,
   * as a response; `unknown` when there is none.
   */
  private buildEventType(
    endpoint: IEndpoint,
    streamedBody: IStreamedBody | null,
    context: ISdkModelBuildContext,
  ): TypeReference {
    const { successResponse } = endpoint;
    const responseContext = { ...context, direction: SchemaDirection.response };
    if (successResponse === null) {
      return this.typeReferenceService.buildTypeReference(undefined, responseContext, []);
    }
    if (streamedBody === null) {
      return this.typeReferenceService.buildTypeReference(
        successResponse.schema ?? undefined,
        responseContext,
        successResponse.schemaLocation,
      );
    }
    const { mediaType } = streamedBody;
    return this.typeReferenceService.buildTypeReference(
      successResponse.content?.[mediaType]?.schema,
      responseContext,
      [
        ...(this.specPointerService.parse(successResponse.specPointer) ?? []),
        'content',
        mediaType,
        'schema',
      ],
    );
  }

  /**
   * Resolves `stream_event_model` to a use of the declared model it links to.
   *
   * @returns the model, or `null` when the block names none or, after `Model/NotFound`, names a
   *   link no declared model of the method's own resource has. The config reference says the model
   *   must be defined in the same resource; the catalogue gives that rule no code of its own, so a
   *   model of another resource, parent and child resources included, is reported as not found
   *   (stainlex's reading, UNCONFIRMED).
   */
  private resolveEventModel(
    source: IMethodBindingSource,
    block: IMethodStreamingConfig,
    context: ISdkModelBuildContext,
  ): TypeReference | null {
    const link = block.stream_event_model;
    if (link === undefined) {
      return null;
    }
    const name = context.modelNamesByLink.get(link);
    const resourcePath = source.methodTokens
      .filter((_token, index) => index % 2 === 1)
      .slice(0, -1)
      .join('.');
    if (name !== undefined && link.slice(0, link.lastIndexOf('.')) === resourcePath) {
      return { kind: TypeReferenceKind.model, name, isNullable: false, isEmptyObject: false };
    }
    const keyNames = ['stream_event_model'];
    context.collector.add({
      code: 'Model/NotFound',
      severity: DiagnosticSeverity.error,
      message: `${this.formatStreamingKey(source, keyNames)} links to ${link}, which is not a declared model of the method's resource, ${resourcePath}.`,
      location: this.locateStreamingKey(source, keyNames, context),
      target: null,
      fix: "Name a model the method's own resource declares, as <resource>.<model> or <resource>.<subresource>.<model>.",
    });
    return null;
  }

  /**
   * Resolves the base name of the split params types: `params_type_name`, else the method's params
   * type name, raising `Streaming/CannotInferParamsName` for a dual-mode method.
   */
  private resolveParamsBaseName(
    source: IMethodBindingSource,
    block: IMethodStreamingConfig,
    paramsTypeName: string | null,
    context: ISdkModelBuildContext,
  ): string | null {
    if (block.params_type_name !== undefined) {
      return block.params_type_name;
    }
    if (block.param_discriminator !== null) {
      context.collector.add({
        code: 'Streaming/CannotInferParamsName',
        severity: DiagnosticSeverity.note,
        message: `${this.formatStreamingKey(source, [])} sets no params_type_name, so the split params types are named after ${paramsTypeName ?? 'the method'}.`,
        location: this.locateStreamingKey(source, [], context),
        target: null,
        fix: 'Set params_type_name to the base name of the streaming and non-streaming params types.',
      });
    }
    return paramsTypeName;
  }

  /** Writes the key path of the method's `streaming` block, or of one of its keys. */
  private formatStreamingKey(source: IMethodBindingSource, keyNames: readonly string[]): string {
    return this.keyPathService.format([...source.methodTokens, 'streaming', ...keyNames]);
  }

  /**
   * Locates the method's `streaming` block, or one of its keys. Only the config declares one: an
   * `x-stainless-method` does not take the key (F8).
   */
  private locateStreamingKey(
    source: IMethodBindingSource,
    keyNames: readonly string[],
    context: ISdkModelBuildContext,
  ): IDiagnosticLocation {
    return this.keyPathService.locateConfigKey(context.configDocument, [
      ...source.methodTokens,
      'streaming',
      ...keyNames,
    ]);
  }
}
