import { isJsonArray, isJsonObject, type IJsonObject, type JsonValue } from '@stainlex/config';

/** Keywords whose value is one schema (or, for `items`, a list of them). */
const schemaKeywords: ReadonlySet<string> = new Set([
  'items',
  'additionalItems',
  'additionalProperties',
  'unevaluatedItems',
  'unevaluatedProperties',
  'propertyNames',
  'contains',
  'not',
  'if',
  'then',
  'else',
]);

/** Keywords whose value is a list of schemas. */
const listKeywords: ReadonlySet<string> = new Set(['allOf', 'anyOf', 'oneOf', 'prefixItems']);

/** Keywords whose value maps names to schemas. */
const mapKeywords: ReadonlySet<string> = new Set([
  'properties',
  'patternProperties',
  '$defs',
  'definitions',
  'dependentSchemas',
]);

/**
 * Rewrites the OpenAPI-only schema keywords Ajv rejects into forms it validates (appendix A.6).
 *
 * @remarks
 * `nullable` needs no rewrite (spike 901). `discriminator` is dropped, so Ajv validates the `oneOf` / `anyOf` itself;
 * its `mapping` and tag rules are not something Ajv can compile. In an OpenAPI 3.0 document a boolean
 * `exclusiveMinimum` / `exclusiveMaximum` modifies `minimum` / `maximum`; it becomes the numeric form.
 */
export class OpenApiSchemaTranslatorService {
  /**
   * Translates a schema, and every schema inside it.
   *
   * @remarks
   * Only schema positions are walked: the values of the subschema keywords, the values of `properties` and the like
   * (never their keys), and `components.schemas`. `enum`, `const`, `default` and `example` values are data and stay
   * as written.
   *
   * @param schema - a schema; it is not changed.
   * @returns a translated copy.
   */
  translate(schema: IJsonObject): IJsonObject {
    const copy: Record<string, JsonValue> = {};
    for (const [key, value] of Object.entries(schema)) {
      if (!this.isDiscriminator(key, value)) {
        copy[key] = this.translateKeyword(key, value);
      }
    }
    return this.rewriteBounds(copy, schema);
  }

  /** The value of one keyword: translated when it holds schemas, kept as written when it holds data. */
  private translateKeyword(key: string, value: JsonValue): JsonValue {
    if (key === 'components') {
      return this.translateComponents(value);
    }
    if (mapKeywords.has(key)) {
      return isJsonObject(value) ? this.translateMap(value) : value;
    }
    if (listKeywords.has(key)) {
      return isJsonArray(value) ? value.map((item) => this.translateSchemaValue(item)) : value;
    }
    return schemaKeywords.has(key) ? this.translateSchemaValue(value) : value;
  }

  /** The spec's `components`: only `schemas` holds schemas. */
  private translateComponents(value: JsonValue): JsonValue {
    if (!isJsonObject(value) || !isJsonObject(value.schemas)) {
      return value;
    }
    return { ...value, schemas: this.translateMap(value.schemas) };
  }

  /** A schema position: an object is translated, a boolean schema or an array (`items` as a list) handled. */
  private translateSchemaValue(node: JsonValue): JsonValue {
    if (isJsonArray(node)) {
      return node.map((item) => this.translateSchemaValue(item));
    }
    return isJsonObject(node) ? this.translate(node) : node;
  }

  /** An object whose values are schemas, such as `properties`. */
  private translateMap(map: IJsonObject): IJsonObject {
    return Object.fromEntries(
      Object.entries(map).map(([name, schema]) => [name, this.translateSchemaValue(schema)]),
    );
  }

  /** A schema's `discriminator` keyword, as opposed to a property that happens to be named so. */
  private isDiscriminator(key: string, value: JsonValue): boolean {
    return key === 'discriminator' && isJsonObject(value) && typeof value.propertyName === 'string';
  }

  /** Turns `exclusiveMinimum: true` with `minimum: n` into `exclusiveMinimum: n`; `false` is removed. */
  private rewriteBounds(copy: Record<string, JsonValue>, original: IJsonObject): IJsonObject {
    for (const [exclusive, bound] of [
      ['exclusiveMinimum', 'minimum'],
      ['exclusiveMaximum', 'maximum'],
    ] as const) {
      const flag = original[exclusive];
      const limit = original[bound];
      if (typeof flag === 'boolean') {
        delete copy[exclusive];
        if (flag && typeof limit === 'number') {
          delete copy[bound];
          copy[exclusive] = limit;
        }
      }
    }
    return copy;
  }
}
