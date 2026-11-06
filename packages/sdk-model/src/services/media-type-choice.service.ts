import { isJsonArray } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type {
  IOpenApiMediaType,
  IOpenApiSchema,
  OpenApiSchemaNode,
  SpecPointerService,
} from '@stainlex/openapi';

import {
  eventStreamMediaType,
  formUrlEncodedMediaType,
  multipartFormMediaType,
} from '../constants/media-type-encoding.constant.js';
import {
  isJsonMediaType,
  jsonMediaType,
  toMediaTypeEssence,
} from '../constants/openapi.constant.js';
import {
  binaryFormat,
  isFileSchema,
  isObjectSchema,
  openApi31Prefix,
} from '../constants/schema-shape.constant.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IEndpointBody } from '../interfaces/i-endpoint-body.js';
import type { ILocatedSchemaNode } from '../interfaces/i-located-schema-node.js';
import type { IMediaTypeModel } from '../interfaces/i-media-type-model.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { IUploadSchemaWalk } from '../interfaces/i-upload-schema-walk.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The prefix of the multipart media types, none of which a response is read as (MB-4). */
const multipartMediaTypePrefix = 'multipart/';

/** The keywords whose entries are composed into a schema, each walked for a file (F15). */
const compositionKeys = ['allOf', 'anyOf', 'oneOf'] as const;

/** The prefix of the text media types, whose response is read as a string (MB-4). */
const textMediaTypePrefix = 'text/';

/**
 * Chooses the media type each body travels as (MB-5), and raises the F15 findings about a method's
 * bodies.
 *
 * @remarks
 * `MediaTypeChoiceService` is an unconfirmed name (M2b task 67). Every finding goes through
 * `SchemaDiagnosticService.report`, so a body several methods share (an alias, a `$ref`'d body) is
 * reported once. The severities are the catalogue's.
 */
export class MediaTypeChoiceService {
  /**
   * @param targetAttributeService - reads an `x-stainless-only` list as the targets it leaves out.
   * @param schemaDiagnosticService - raises each finding once per build.
   * @param specPointerService - writes the pointer each finding sits at.
   * @param typeReferenceService - follows a body schema's `$ref` chain to the schema it ends at.
   */
  constructor(
    private readonly targetAttributeService: TargetAttributeService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
    private readonly specPointerService: SpecPointerService,
    private readonly typeReferenceService: TypeReferenceService,
  ) {}

  /**
   * Lists a request body's or response's media types, each with the targets its `x-stainless-only`
   * leaves out (F8).
   *
   * @param content - the body's `content`, or `null` when it declares none.
   * @returns the media types in spec order; empty for no `content`.
   */
  listMediaTypes(content: Readonly<Record<string, IOpenApiMediaType>> | null): IMediaTypeModel[] {
    return Object.entries(content ?? {}).map(([mediaType, entry]) => {
      const only = entry['x-stainless-only'];
      const languages =
        only !== undefined && isJsonArray(only)
          ? only.flatMap((language) => (typeof language === 'string' ? [language] : []))
          : undefined;
      return { mediaType, excludedTargets: this.targetAttributeService.readOnly(languages) };
    });
  }

  /**
   * Chooses the media type a body travels as (MB-5): among the media types whose `x-stainless-only`
   * leaves out none of the generated targets, `application/json` when offered, else the first JSON
   * media type, else the first of any, in code-unit order (P3). When none serves every generated
   * target, the same rule runs over all of them, and a writer it leaves out refuses the method
   * (`excludedMediaType`, owner F15 (phase 2)).
   *
   * @param mediaTypes - the body's media types, from `listMediaTypes`.
   * @param generatedTargets - the enabled targets that have a writer.
   * @returns the media type, or `''` when the body offers none.
   */
  chooseMediaType(
    mediaTypes: readonly IMediaTypeModel[],
    generatedTargets: readonly string[],
  ): string {
    const served = mediaTypes.filter(({ excludedTargets }) =>
      generatedTargets.every((target) => !excludedTargets.includes(target)),
    );
    const candidates = (served.length > 0 ? served : mediaTypes)
      .map(({ mediaType }) => mediaType)
      .sort();
    if (candidates.includes(jsonMediaType)) {
      return jsonMediaType;
    }
    return candidates.find((candidate) => isJsonMediaType(candidate)) ?? candidates.at(0) ?? '';
  }

  /**
   * Tells whether a method's upload can be built: a `multipart/form-data` body whose schema is an
   * object, in which every `format: binary` schema, at any depth and through any `$ref`, is a
   * string. Any other multipart body is `Method/InvalidBinaryUpload` (Error), and the method is left
   * out (F15). A multipart body with no schema is one too: F15 calls an upload with an invalid body
   * schema an Error, where a schema-less JSON body is one `unknown` parameter (M2-Q46).
   *
   * @param endpoint - the endpoint the method is bound to.
   * @param context - the spec, the collector, the findings already raised and the declared models.
   * @returns `false` after the finding; `true` for a valid upload and for any other body.
   */
  checkUpload(endpoint: IEndpoint, context: ISchemaContext): boolean {
    const { requestBody } = endpoint;
    if (requestBody === null || !this.hasEssence(requestBody, multipartFormMediaType)) {
      return true;
    }
    const reason = this.findUploadFault(requestBody, context);
    if (reason === null) {
      return true;
    }
    this.schemaDiagnosticService.report(context, {
      code: 'Method/InvalidBinaryUpload',
      severity: DiagnosticSeverity.error,
      message: `The multipart/form-data request body of ${endpoint.key} cannot be uploaded: ${reason}, so the method is not generated.`,
      jsonPointer: this.specPointerService.format(requestBody.schemaLocation),
      fix: 'Give the body an object schema whose file properties are type: string with format: binary.',
    });
    return false;
  }

  /**
   * Raises the Notes about a method's bodies (F15): `Method/FormUrlEncodedBody` on a form-urlencoded
   * body, `Method/OptionalBinaryRequestBody` on an optional binary body (made required by
   * `BodyParameterService`), and the response Notes of `reportResponseShape`.
   *
   * @param endpoint - the endpoint the method is bound to.
   * @param isBinaryBody - whether the request body travels as `RequestEncoding.binary`.
   * @param context - the spec, the collector and the findings already raised.
   */
  reportBodyShapes(endpoint: IEndpoint, isBinaryBody: boolean, context: ISpecContext): void {
    const { requestBody } = endpoint;
    if (requestBody !== null && this.hasEssence(requestBody, formUrlEncodedMediaType)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Method/FormUrlEncodedBody',
        severity: DiagnosticSeverity.note,
        message: `The request body of ${endpoint.key} is application/x-www-form-urlencoded, which stainlex encodes with the query rules; Stainless's handling of it is UNCONFIRMED.`,
        jsonPointer: requestBody.specPointer,
        fix: null,
      });
    }
    if (requestBody !== null && isBinaryBody && !requestBody.isRequired) {
      this.schemaDiagnosticService.report(context, {
        code: 'Method/OptionalBinaryRequestBody',
        severity: DiagnosticSeverity.note,
        message: `The ${requestBody.mediaType ?? ''} request body of ${endpoint.key} is optional, so it is made required.`,
        jsonPointer: requestBody.specPointer,
        fix: 'Set required: true on the request body.',
      });
    }
    this.reportResponseShape(endpoint, context);
  }

  /**
   * Raises the Notes about a success response the SDK reads in another way than its spec says
   * (MB-4): a `text/*` response whose schema is not `type: string` is
   * `Response/SchemaTypeNotValidForText` and still read as a string; a `multipart/*` response is
   * `Response/UnsupportedContentType` and read as bytes. The event stream is a `text/*` type with
   * its own reading (F14), so it raises neither. A text response with no schema raises nothing
   * (stainlex's reading, UNCONFIRMED).
   */
  private reportResponseShape(endpoint: IEndpoint, context: ISpecContext): void {
    const { successResponse } = endpoint;
    const mediaType = successResponse?.mediaType ?? null;
    if (successResponse === null || mediaType === null) {
      return;
    }
    const essence = toMediaTypeEssence(mediaType);
    if (essence.startsWith(multipartMediaTypePrefix)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Response/UnsupportedContentType',
        severity: DiagnosticSeverity.note,
        message: `The ${successResponse.key} response of ${endpoint.key} is ${essence}, which the SDK does not parse, so it is returned as bytes.`,
        jsonPointer: this.specPointerService.format([
          ...(this.specPointerService.parse(successResponse.specPointer) ?? []),
          'content',
          mediaType,
        ]),
        fix: null,
      });
    } else if (this.isUntypedText(successResponse, essence, context)) {
      this.schemaDiagnosticService.report(context, {
        code: 'Response/SchemaTypeNotValidForText',
        severity: DiagnosticSeverity.note,
        message: `The ${successResponse.key} response of ${endpoint.key} is ${essence}, whose schema is not type: string, so it is returned as a string.`,
        jsonPointer: this.specPointerService.format(successResponse.schemaLocation),
        fix: 'Give the text response the schema type: string.',
      });
    }
  }

  /** Whether a `text/*` response other than the event stream has a schema that is not a string. */
  private isUntypedText(
    successResponse: IEndpointBody,
    essence: string,
    context: ISpecContext,
  ): boolean {
    const written = successResponse.schema;
    if (!essence.startsWith(textMediaTypePrefix) || essence === eventStreamMediaType) {
      return false;
    }
    const schema = written === null ? null : this.typeReferenceService.findSchema(written, context);
    return schema !== null && schema.type !== 'string';
  }

  /**
   * Finds what keeps a multipart body from being uploaded.
   *
   * @returns the reason, worded for the finding, or `null` for a valid upload.
   */
  private findUploadFault(requestBody: IEndpointBody, context: ISchemaContext): string | null {
    const written = requestBody.schema;
    const schema = written === null ? null : this.typeReferenceService.findSchema(written, context);
    if (written === null || schema === null || !isObjectSchema(schema)) {
      return 'its schema is not an object';
    }
    const pointer = this.walkUpload(
      written,
      this.specPointerService.format(requestBody.schemaLocation),
      {
        context,
        followedReferences: new Set<string>(),
        findAt: (node, jsonPointer) =>
          node.format === binaryFormat && node.type !== 'string' ? jsonPointer : null,
      },
    );
    return pointer === null ? null : `the format: binary schema at ${pointer} is not a string`;
  }

  /**
   * Finds where a multipart body reaches a declared model that holds a file (F15): through a
   * property `$ref`, an `allOf` entry or a `deduplicate` match, at any depth. The model is typed once
   * for every use, so its file would be a `string`; the method lists the body as
   * `UnmodelledShapeKind.fileInDeclaredModel`, which a writer refuses (UNCONFIRMED). The body's own
   * schema is not such a use: its fields are read where they are written.
   *
   * @param endpoint - the endpoint the method is bound to.
   * @param context - the spec and the declared models.
   * @returns the pointer of the first such use, or `null`.
   */
  findDeclaredModelFile(endpoint: IEndpoint, context: ISchemaContext): string | null {
    const { requestBody } = endpoint;
    const written = requestBody?.schema ?? null;
    if (
      requestBody === null ||
      written === null ||
      !this.hasEssence(requestBody, multipartFormMediaType)
    ) {
      return null;
    }
    const bodyPointer = this.specPointerService.format(requestBody.schemaLocation);
    return this.walkUpload(written, bodyPointer, {
      context,
      followedReferences: new Set<string>(),
      findAt: (schema, jsonPointer) =>
        jsonPointer !== bodyPointer && this.isFileHoldingModel(schema, jsonPointer, context)
          ? jsonPointer
          : null,
    });
  }

  /**
   * Whether a schema is a declared model, by its `$ref` or a `deduplicate` pointer, that holds a
   * file at any depth.
   */
  private isFileHoldingModel(
    schema: IOpenApiSchema,
    jsonPointer: string,
    context: ISchemaContext,
  ): boolean {
    const isDeclared =
      (schema.$ref !== undefined && context.modelNamesByReference.has(schema.$ref)) ||
      context.modelNamesByDuplicatePointer.has(jsonPointer);
    const isOpenApi31 = context.spec.document.openapi.startsWith(openApi31Prefix);
    return (
      isDeclared &&
      this.walkUpload(schema, jsonPointer, {
        context,
        followedReferences: new Set<string>(),
        findAt: (node, at) => (isFileSchema(node, isOpenApi31) ? at : null),
      }) !== null
    );
  }

  /**
   * Walks a schema and every schema under it, through each `$ref` once, until `walk.findAt` finds
   * one.
   *
   * @returns the pointer `findAt` gives, or `null` when nothing matches.
   */
  private walkUpload(
    node: OpenApiSchemaNode | undefined,
    jsonPointer: string,
    walk: IUploadSchemaWalk,
  ): string | null {
    if (node === undefined || typeof node === 'boolean') {
      return null;
    }
    const found = walk.findAt(node, jsonPointer);
    const reference = node.$ref;
    if (found !== null || reference === undefined) {
      return found ?? this.walkChildren(node, jsonPointer, walk);
    }
    if (walk.followedReferences.has(reference)) {
      return null;
    }
    walk.followedReferences.add(reference);
    const target = this.typeReferenceService.findSchema(node, walk.context);
    return this.walkUpload(
      target ?? undefined,
      this.schemaDiagnosticService.toSchemaPointer(reference),
      walk,
    );
  }

  /** Walks each child schema of a schema: its properties, compositions, items and extra keys. */
  private walkChildren(
    schema: IOpenApiSchema,
    jsonPointer: string,
    walk: IUploadSchemaWalk,
  ): string | null {
    const segments = this.specPointerService.parse(jsonPointer) ?? [];
    const { items, additionalProperties } = schema;
    const children: Array<Omit<ILocatedSchemaNode, 'fallbackName'>> = [
      ...Object.entries(schema.properties ?? {}).map(([name, node]) => ({
        node,
        location: ['properties', name],
      })),
      ...compositionKeys.flatMap((key) =>
        (schema[key] ?? []).map((node, index) => ({ node, location: [key, String(index)] })),
      ),
      ...(items === undefined ? [] : [{ node: items, location: ['items'] }]),
      ...(additionalProperties === undefined
        ? []
        : [{ node: additionalProperties, location: ['additionalProperties'] }]),
    ];
    for (const { node, location } of children) {
      const pointer = this.specPointerService.format([...segments, ...location]);
      const found = this.walkUpload(node, pointer, walk);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }

  /** Whether a body travels as a media type of this essence. */
  private hasEssence(body: IEndpointBody, essence: string): boolean {
    return body.mediaType !== null && toMediaTypeEssence(body.mediaType) === essence;
  }
}
