import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';
import type { IOpenApiSchema, OpenApiSchemaNode, SpecPointerService } from '@stainlex/openapi';

import { jsonMediaType } from '../constants/openapi.constant.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IMethodBindingSource } from '../interfaces/i-method-binding-source.js';
import type { IResponseEnvelopeOutcome } from '../interfaces/i-response-envelope-outcome.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { TypeReferenceService } from './type-reference.service.js';

/**
 * Types a method's success response, unwrapping its envelope where the config asks (F6).
 *
 * @remarks
 * - A method's `unwrap_response` names the property to return, or `false` keeps the envelope.
 *   Otherwise `settings.unwrap_response_fields` lists the properties unwrapped automatically, and
 *   only from an envelope that has no other property unless
 *   `settings.unwrap_multiproperty_response_fields` is `true`.
 * - Only an explicit `unwrap_response` raises `Response/TypeNotObjectForEnvelope` (no JSON object
 *   response, including none at all or a nullable one) and `Method/MissingEnvelopeUnwrap`. The
 *   SDK-wide list leaves such responses alone without a finding, since it is written for the
 *   responses that are envelopes; it raises `Method/AmbiguousEnvelopeUnwrap` when several
 *   properties match (UNCONFIRMED, D38).
 * - An envelope is a schema with its own `properties`: `allOf` parts are not read, and an optional
 *   envelope property is unwrapped to its type all the same (UNCONFIRMED, D38). `unwrap_response:
 *   true`, which the schema admits, is read as absent (UNCONFIRMED, D38).
 * - The unwrapped property's type is built as the root of the method's response, so it takes the
 *   method's inferred response name, or is the model it references.
 */
export class ResponseEnvelopeService {
  /**
   * @param typeReferenceService - resolves the envelope and types the response.
   * @param keyPathService - writes the key paths that locate the findings.
   * @param specPointerService - reads the pointer of an envelope written as a `$ref`.
   */
  constructor(
    private readonly typeReferenceService: TypeReferenceService,
    private readonly keyPathService: KeyPathService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Types a method's JSON success response, or its envelope property's.
   *
   * @param source - the method's key tokens and declaration.
   * @param endpoint - the endpoint it calls.
   * @param successStatus - its success status, if it declares one.
   * @param context - the build context, whose collector receives the envelope findings.
   * @returns the type the method resolves to and the property unwrapped, if any.
   */
  buildResponseType(
    source: IMethodBindingSource,
    endpoint: IEndpoint,
    successStatus: string | undefined,
    context: ISdkModelBuildContext,
  ): IResponseEnvelopeOutcome {
    const schema = this.findResponseSchema(endpoint, successStatus);
    if (successStatus === undefined || schema === undefined) {
      this.reportNotObject(source, context);
      return { responseType: null, responseEnvelopeProperty: null };
    }
    const location = [
      'paths',
      endpoint.path,
      endpoint.httpMethod,
      'responses',
      successStatus,
      'content',
      jsonMediaType,
      'schema',
    ];
    const envelope = this.resolveEnvelope(schema, context);
    const property = this.selectEnvelopeProperty(source, envelope, context);
    if (envelope === null || property === null) {
      return {
        responseType: this.typeReferenceService.buildTypeReference(schema, context, location),
        responseEnvelopeProperty: null,
      };
    }
    const envelopeLocation =
      schema.$ref === undefined ? location : this.locateReference(schema.$ref, location);
    return {
      responseType: this.typeReferenceService.buildTypeReference(
        envelope.properties?.[property],
        context,
        [...envelopeLocation, 'properties', property],
      ),
      responseEnvelopeProperty: property,
    };
  }

  /** Finds the JSON schema of the success response, if it has one. */
  private findResponseSchema(
    endpoint: IEndpoint,
    successStatus: string | undefined,
  ): IOpenApiSchema | undefined {
    const response =
      successStatus === undefined ? undefined : endpoint.operation.responses?.[successStatus];
    return response?.content?.[jsonMediaType]?.schema;
  }

  /**
   * Resolves the response schema to the object an envelope must be.
   *
   * @returns the object schema, or `null` when the response is not a non-nullable object.
   */
  private resolveEnvelope(
    schema: IOpenApiSchema,
    context: ISdkModelBuildContext,
  ): IOpenApiSchema | null {
    const resolved = this.typeReferenceService.resolveSchema(schema, context);
    if (resolved === null || schema.nullable === true || resolved.nullable === true) {
      return null;
    }
    return resolved.type === 'object' || resolved.properties !== undefined ? resolved : null;
  }

  /**
   * Picks the envelope property to unwrap, reporting why there is none where the config asked.
   *
   * @returns the property's name, or `null` to keep the response as it is.
   */
  private selectEnvelopeProperty(
    source: IMethodBindingSource,
    envelope: IOpenApiSchema | null,
    context: ISdkModelBuildContext,
  ): string | null {
    const unwrap = source.declaration.unwrap_response;
    if (unwrap === false) {
      return null;
    }
    if (typeof unwrap === 'string') {
      return this.selectNamedProperty(source, unwrap, envelope, context);
    }
    return this.selectListedProperty(source, envelope?.properties ?? {}, context);
  }

  /**
   * Picks the property `settings.unwrap_response_fields` lists, from an envelope that has no other
   * property unless `settings.unwrap_multiproperty_response_fields` is `true`.
   *
   * @returns the property, or `null`, with `Method/AmbiguousEnvelopeUnwrap` when several match.
   */
  private selectListedProperty(
    source: IMethodBindingSource,
    properties: Readonly<Record<string, OpenApiSchemaNode>>,
    context: ISdkModelBuildContext,
  ): string | null {
    const settings = context.config.settings;
    const matching = (settings?.unwrap_response_fields ?? []).filter((name) =>
      Object.hasOwn(properties, name),
    );
    if (matching.length > 1) {
      this.reportAmbiguousEnvelope(source, matching, context);
      return null;
    }
    const isUnwrappedBesideOthers = settings?.unwrap_multiproperty_response_fields === true;
    const isAlone = Object.keys(properties).length === 1;
    return isAlone || isUnwrappedBesideOthers ? (matching[0] ?? null) : null;
  }

  /**
   * Reports an envelope with several properties `settings.unwrap_response_fields` lists.
   *
   * @param source - the method.
   * @param matching - the properties, in the setting's order.
   * @param context - the build context.
   */
  private reportAmbiguousEnvelope(
    source: IMethodBindingSource,
    matching: readonly string[],
    context: ISdkModelBuildContext,
  ): void {
    context.collector.add({
      code: 'Method/AmbiguousEnvelopeUnwrap',
      severity: DiagnosticSeverity.warning,
      message: `The response has several properties listed in settings.unwrap_response_fields (${matching.join(', ')}), so it is not unwrapped.`,
      location: this.locate(source.methodTokens, context),
      target: null,
      fix: 'Set unwrap_response on the method to the property to return.',
    });
  }

  /**
   * Checks the property a method's `unwrap_response` names.
   *
   * @returns the property, or `null` with `Response/TypeNotObjectForEnvelope` or
   *   `Method/MissingEnvelopeUnwrap`.
   */
  private selectNamedProperty(
    source: IMethodBindingSource,
    property: string,
    envelope: IOpenApiSchema | null,
    context: ISdkModelBuildContext,
  ): string | null {
    if (envelope === null) {
      this.reportNotObject(source, context);
      return null;
    }
    if (Object.hasOwn(envelope.properties ?? {}, property)) {
      return property;
    }
    context.collector.add({
      code: 'Method/MissingEnvelopeUnwrap',
      severity: DiagnosticSeverity.warning,
      message: `unwrap_response names '${property}', which the response does not have, so it is not unwrapped.`,
      location: this.locate([...source.methodTokens, 'unwrap_response'], context),
      target: null,
      fix: 'Name a property of the response, or remove unwrap_response.',
    });
    return null;
  }

  /**
   * Reports a method whose `unwrap_response` names a property of a response that is not a JSON
   * object; nothing for a method without one.
   */
  private reportNotObject(source: IMethodBindingSource, context: ISdkModelBuildContext): void {
    if (typeof source.declaration.unwrap_response !== 'string') {
      return;
    }
    context.collector.add({
      code: 'Response/TypeNotObjectForEnvelope',
      severity: DiagnosticSeverity.error,
      message:
        'unwrap_response is set, but the success response is not a JSON object, so it is not unwrapped.',
      location: this.locate([...source.methodTokens, 'unwrap_response'], context),
      target: null,
      fix: 'Remove unwrap_response, or set it to false.',
    });
  }

  /** Locates a key of the config. */
  private locate(
    keyTokens: readonly string[],
    context: ISdkModelBuildContext,
  ): IDiagnosticLocation {
    return {
      spec: null,
      config: context.configDocument.positions.positionOf(this.keyPathService.format(keyTokens)),
    };
  }

  /**
   * The pointer segments of the schema a local `$ref` names, so the unwrapped property's findings
   * are located where it is written; the response's own location for any other reference.
   *
   * @remarks
   * The first hop of a reference chain is used: a chain of bare references locates the property's
   * findings at the first target, which is a bare reference itself.
   */
  private locateReference(reference: string, fallback: readonly string[]): readonly string[] {
    return reference.startsWith('#')
      ? (this.specPointerService.parse(reference.slice(1)) ?? fallback)
      : fallback;
  }
}
