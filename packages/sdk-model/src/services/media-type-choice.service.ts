import { isJsonArray } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiMediaType, IOpenApiSchema, SpecPointerService } from '@stainlex/openapi';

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
import { binaryFormat, isObjectSchema } from '../constants/schema-shape.constant.js';
import type { IEndpoint } from '../interfaces/i-endpoint.js';
import type { IEndpointBody } from '../interfaces/i-endpoint-body.js';
import type { IMediaTypeModel } from '../interfaces/i-media-type-model.js';
import type { ISpecContext } from '../interfaces/i-spec-context.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';
import type { TargetAttributeService } from './target-attribute.service.js';
import type { TypeReferenceService } from './type-reference.service.js';

/** The prefix of the multipart media types, none of which a response is read as (MB-4). */
const multipartMediaTypePrefix = 'multipart/';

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
   * object, each of whose `format: binary` properties is a string. Any other multipart body is
   * `Method/InvalidBinaryUpload` (Error), and the method is left out (F15).
   *
   * @param endpoint - the endpoint the method is bound to.
   * @param context - the spec, the collector and the findings already raised.
   * @returns `false` after the finding; `true` for a valid upload and for any other body.
   */
  checkUpload(endpoint: IEndpoint, context: ISpecContext): boolean {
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
  private findUploadFault(requestBody: IEndpointBody, context: ISpecContext): string | null {
    const written = requestBody.schema;
    const schema = written === null ? null : this.typeReferenceService.findSchema(written, context);
    if (schema === null || !isObjectSchema(schema)) {
      return 'its schema is not an object';
    }
    const property = this.findNonStringBinary(schema, context);
    return property === undefined
      ? null
      : `its property ${property} has format: binary but is not a string`;
  }

  /** Finds the first property of an upload schema with `format: binary` that is not a string. */
  private findNonStringBinary(schema: IOpenApiSchema, context: ISpecContext): string | undefined {
    return Object.entries(schema.properties ?? {}).find(([, node]) => {
      const property =
        typeof node === 'boolean' ? null : this.typeReferenceService.findSchema(node, context);
      return property?.format === binaryFormat && property.type !== 'string';
    })?.[0];
  }

  /** Whether a body travels as a media type of this essence. */
  private hasEssence(body: IEndpointBody, essence: string): boolean {
    return body.mediaType !== null && toMediaTypeEssence(body.mediaType) === essence;
  }
}
