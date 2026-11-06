import { openapi31Version } from '../constants/spec-version.constant.js';
import type { IOpenApiComponents } from '../interfaces/i-openapi-components.js';
import type { IOpenApiDocument } from '../interfaces/i-openapi-document.js';
import type { IOpenApiMediaType } from '../interfaces/i-openapi-media-type.js';
import type { IOpenApiOperation } from '../interfaces/i-openapi-operation.js';
import type { IOpenApiParameter } from '../interfaces/i-openapi-parameter.js';
import type { IOpenApiPathItem } from '../interfaces/i-openapi-path-item.js';
import type { IOpenApiRequestBody } from '../interfaces/i-openapi-request-body.js';
import type { IOpenApiResponse } from '../interfaces/i-openapi-response.js';
import type { IOpenApiSchema, OpenApiSchemaNode } from '../interfaces/i-openapi-schema.js';
import type { ReferenceResolverService } from './reference-resolver.service.js';

/** The keys of a path item that hold an operation, in the order the OpenAPI specification lists them. */
const operationKeys = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

/** The keys of a schema that hold a list of schemas. */
const schemaListKeys = ['allOf', 'anyOf', 'oneOf'] as const;

/** Extension keys, which sit beside paths and status codes but are neither. */
const extensionKeyPrefix = 'x-';

/**
 * Puts a validated document into the one form every later stage reads: 3.1 nullable types in the
 * 3.0 form, and no `x-` extension keys among the paths or the status codes.
 *
 * @remarks
 * The extension keys are dropped so that `paths` and `responses` hold only what their types say
 * (path items and responses), and a stage iterating them cannot trip over an `x-` entry. A 3.1 `type: [T, "null"]` and a 3.0 `nullable: true` are the same nullable (F1, F19), so the
 * document is read in one form. Only real schema nodes are rewritten, by walking the typed subset
 * rather than the raw data: a generic walk would rewrite an `example` or `default` payload that
 * happens to contain a `type` array. The input is never mutated; the result is a new tree.
 *
 * A schema carrying a valid schema object in `x-stainless-override-schema` is replaced by it,
 * normalised in turn (F8); any other value is left for the extension scan to report: the typed document is what generation reads, so the override applies to
 * the SDK model only, and the mock spec, written from the bundled document, keeps the original.
 */
export class OpenApiNormaliserService {
  /**
   * @param referenceResolverService - tells a valid schema object from any other value, so only a
   *   well-formed `x-stainless-override-schema` replaces a schema.
   */
  constructor(private readonly referenceResolverService: ReferenceResolverService) {}

  /**
   * Normalises every schema the typed subset reaches: component schemas, and the schemas of
   * parameters, request bodies and responses (of `paths` and of the 3.1 `webhooks` alike), both
   * inline and under `components.parameters`, `requestBodies` and `responses`. A 3.0 document's
   * `webhooks`, not an OpenAPI 3.0 field and never checked, is left out; a 3.1 one keeps its `x-`
   * names, which are webhook names there, not extensions.
   *
   * @param document - a validated document.
   * @returns a new document with `[T, "null"]` replaced by `T` and `nullable: true`, and without
   *   `x-` keys under `paths` or `responses`. A union of several non-null types, such as
   *   `[integer, number]`, is left as the array it is.
   */
  normalise(document: IOpenApiDocument): IOpenApiDocument {
    const { webhooks, ...rest } = document;
    const normalised: IOpenApiDocument = { ...rest };
    if (document.paths !== undefined) {
      normalised.paths = this.mapRecord(this.withoutExtensions(document.paths), (pathItem) =>
        this.normalisePathItem(pathItem),
      );
    }
    if (webhooks !== undefined && openapi31Version.test(document.openapi)) {
      normalised.webhooks = this.mapRecord(webhooks, (pathItem) =>
        this.normalisePathItem(pathItem),
      );
    }
    if (document.components !== undefined) {
      normalised.components = this.normaliseComponents(document.components);
    }
    return normalised;
  }

  /**
   * Normalises the component maps that hold schemas: `schemas`, and the `parameters`,
   * `requestBodies` and `responses` an operation may reach through a `$ref` (ruling S6).
   */
  private normaliseComponents(components: IOpenApiComponents): IOpenApiComponents {
    const { schemas, parameters, requestBodies, responses } = components;
    return {
      ...components,
      ...(schemas === undefined
        ? {}
        : { schemas: this.mapRecord(schemas, (schema) => this.normaliseSchema(schema)) }),
      ...(parameters === undefined
        ? {}
        : { parameters: this.mapRecord(parameters, (item) => this.normaliseParameter(item)) }),
      ...(requestBodies === undefined
        ? {}
        : {
            requestBodies: this.mapRecord(requestBodies, (item) => this.normaliseRequestBody(item)),
          }),
      ...(responses === undefined
        ? {}
        : { responses: this.mapRecord(responses, (item) => this.normaliseResponse(item)) }),
    };
  }

  private normalisePathItem(pathItem: IOpenApiPathItem): IOpenApiPathItem {
    const normalised: IOpenApiPathItem = { ...pathItem };
    if (pathItem.parameters !== undefined) {
      normalised.parameters = pathItem.parameters.map((parameter) =>
        this.normaliseParameter(parameter),
      );
    }
    for (const key of operationKeys) {
      const operation = pathItem[key];
      if (operation !== undefined) {
        normalised[key] = this.normaliseOperation(operation);
      }
    }
    return normalised;
  }

  private normaliseOperation(operation: IOpenApiOperation): IOpenApiOperation {
    const normalised: IOpenApiOperation = { ...operation };
    if (operation.parameters !== undefined) {
      normalised.parameters = operation.parameters.map((parameter) =>
        this.normaliseParameter(parameter),
      );
    }
    if (operation.requestBody !== undefined) {
      normalised.requestBody = this.normaliseRequestBody(operation.requestBody);
    }
    if (operation.responses !== undefined) {
      normalised.responses = this.mapRecord(
        this.withoutExtensions(operation.responses),
        (response) => this.normaliseResponse(response),
      );
    }
    return normalised;
  }

  private normaliseRequestBody(requestBody: IOpenApiRequestBody): IOpenApiRequestBody {
    return requestBody.content === undefined
      ? requestBody
      : { ...requestBody, content: this.normaliseContent(requestBody.content) };
  }

  private normaliseResponse(response: IOpenApiResponse): IOpenApiResponse {
    return response.content === undefined
      ? response
      : { ...response, content: this.normaliseContent(response.content) };
  }

  private normaliseParameter(parameter: IOpenApiParameter): IOpenApiParameter {
    const { schema, content } = parameter;
    return {
      ...parameter,
      ...(schema === undefined ? {} : { schema: this.normaliseSchema(schema) }),
      ...(content === undefined ? {} : { content: this.normaliseContent(content) }),
    };
  }

  private normaliseContent(
    content: Record<string, IOpenApiMediaType>,
  ): Record<string, IOpenApiMediaType> {
    return this.mapRecord(content, (mediaType) =>
      mediaType.schema === undefined
        ? mediaType
        : { ...mediaType, schema: this.normaliseSchema(mediaType.schema) },
    );
  }

  private normaliseSchemaNode(node: OpenApiSchemaNode): OpenApiSchemaNode {
    return typeof node === 'boolean' ? node : this.normaliseSchema(node);
  }

  private normaliseSchema(schema: IOpenApiSchema): IOpenApiSchema {
    const override = schema['x-stainless-override-schema'];
    const replacement =
      override === undefined ? null : this.referenceResolverService.toSchema(override);
    if (replacement !== null) {
      return this.normaliseSchema(replacement);
    }
    const normalised: IOpenApiSchema = { ...schema };
    this.applyNullableType(normalised);
    this.applyNormalisedChildren(normalised);
    return normalised;
  }

  /**
   * Replaces `type: [T, "null"]` with `type: T` and `nullable: true`, in place on a copy the
   * caller owns. Any other array is a genuine union and is left alone.
   */
  private applyNullableType(schema: IOpenApiSchema): void {
    if (!Array.isArray(schema.type)) {
      return;
    }
    const nonNullTypes = schema.type.filter((type) => type !== 'null');
    const [onlyType] = nonNullTypes;
    if (onlyType !== undefined && nonNullTypes.length === 1 && schema.type.includes('null')) {
      schema.type = onlyType;
      schema.nullable = true;
    }
  }

  /**
   * Replaces every child schema of a copy the caller owns with its normalised form.
   */
  private applyNormalisedChildren(schema: IOpenApiSchema): void {
    if (schema.properties !== undefined) {
      schema.properties = this.mapRecord(schema.properties, (child) =>
        this.normaliseSchemaNode(child),
      );
    }
    if (schema.items !== undefined) {
      schema.items = this.normaliseSchemaNode(schema.items);
    }
    if (schema.additionalProperties !== undefined) {
      schema.additionalProperties = this.normaliseSchemaNode(schema.additionalProperties);
    }
    for (const key of schemaListKeys) {
      const children = schema[key];
      if (children !== undefined) {
        schema[key] = children.map((child) => this.normaliseSchemaNode(child));
      }
    }
  }

  private withoutExtensions<T>(record: Record<string, T>): Record<string, T> {
    return Object.fromEntries(
      Object.entries(record).filter(([key]) => !key.startsWith(extensionKeyPrefix)),
    );
  }

  private mapRecord<T>(record: Record<string, T>, map: (value: T) => T): Record<string, T> {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value)]));
  }
}
