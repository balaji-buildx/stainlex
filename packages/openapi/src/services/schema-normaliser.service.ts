import type { IOpenApiDocument } from '../interfaces/i-openapi-document.js';
import type { IOpenApiMediaType } from '../interfaces/i-openapi-media-type.js';
import type { IOpenApiOperation } from '../interfaces/i-openapi-operation.js';
import type { IOpenApiParameter } from '../interfaces/i-openapi-parameter.js';
import type { IOpenApiPathItem } from '../interfaces/i-openapi-path-item.js';
import type { IOpenApiSchema } from '../interfaces/i-openapi-schema.js';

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

/**
 * Rewrites a 3.1 document's nullable types into the 3.0 form that every later stage reads.
 *
 * @remarks
 * A 3.1 `type: [T, "null"]` and a 3.0 `nullable: true` are the same nullable (F1, F19), so the
 * document is read in one form. Only real schema nodes are rewritten, by walking the typed subset
 * rather than the raw data: a generic walk would rewrite an `example` or `default` payload that
 * happens to contain a `type` array. The input is never mutated; the result is a new tree.
 */
export class SchemaNormaliserService {
  /**
   * Normalises every schema the typed subset reaches: component schemas, and the schemas of
   * parameters, request bodies and responses.
   *
   * @param document - a validated document.
   * @returns a new document with `[T, "null"]` replaced by `T` and `nullable: true`. A union of
   *   several non-null types, such as `[integer, number]`, is left as the array it is.
   */
  normaliseNullableTypes(document: IOpenApiDocument): IOpenApiDocument {
    const normalised: IOpenApiDocument = {
      ...document,
      paths: this.mapRecord(document.paths, (pathItem) => this.normalisePathItem(pathItem)),
    };
    if (document.components?.schemas !== undefined) {
      normalised.components = {
        ...document.components,
        schemas: this.mapRecord(document.components.schemas, (schema) =>
          this.normaliseSchema(schema),
        ),
      };
    }
    return normalised;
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
    if (operation.requestBody?.content !== undefined) {
      normalised.requestBody = {
        ...operation.requestBody,
        content: this.normaliseContent(operation.requestBody.content),
      };
    }
    if (operation.responses !== undefined) {
      normalised.responses = this.mapRecord(operation.responses, (response) =>
        response.content === undefined
          ? response
          : { ...response, content: this.normaliseContent(response.content) },
      );
    }
    return normalised;
  }

  private normaliseParameter(parameter: IOpenApiParameter): IOpenApiParameter {
    return parameter.schema === undefined
      ? parameter
      : { ...parameter, schema: this.normaliseSchema(parameter.schema) };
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

  private normaliseSchema(schema: IOpenApiSchema): IOpenApiSchema {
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
      schema.properties = this.mapRecord(schema.properties, (child) => this.normaliseSchema(child));
    }
    if (schema.items !== undefined) {
      schema.items = this.normaliseSchema(schema.items);
    }
    if (typeof schema.additionalProperties === 'object') {
      schema.additionalProperties = this.normaliseSchema(schema.additionalProperties);
    }
    for (const key of schemaListKeys) {
      const children = schema[key];
      if (children !== undefined) {
        schema[key] = children.map((child) => this.normaliseSchema(child));
      }
    }
  }

  private mapRecord<T>(record: Record<string, T>, map: (value: T) => T): Record<string, T> {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value)]));
  }
}
