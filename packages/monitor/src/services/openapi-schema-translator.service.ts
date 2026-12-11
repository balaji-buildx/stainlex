import { isJsonArray, isJsonObject, type IJsonObject, type JsonValue } from '@stainlex/config';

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
   * @param schema - a schema; it is not changed.
   * @returns a translated copy.
   */
  translate(schema: IJsonObject): IJsonObject {
    const copy: Record<string, JsonValue> = {};
    for (const [key, value] of Object.entries(schema)) {
      if (!this.isDiscriminator(key, value)) {
        copy[key] = this.translateValue(value);
      }
    }
    return this.rewriteBounds(copy, schema);
  }

  /** A value inside a schema: arrays and objects are translated, the rest kept. */
  private translateValue(node: JsonValue): JsonValue {
    if (isJsonArray(node)) {
      return node.map((item) => this.translateValue(item));
    }
    return isJsonObject(node) ? this.translate(node) : node;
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
