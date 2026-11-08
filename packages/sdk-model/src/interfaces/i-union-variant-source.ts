import type { OpenApiSchemaNode, IOpenApiSchema } from '@stainlex/openapi';

import type { TypeReference } from './i-type-reference.js';

/**
 * One `oneOf` or `anyOf` entry, already typed, with what naming it needs (F7).
 */
export interface IUnionVariantSource {
  /** The entry as the spec writes it: a `$ref`, an inline schema or a boolean schema. */
  written: OpenApiSchemaNode;
  /**
   * The schema a `$ref` entry points at, or the entry itself when inline; `null` for a boolean
   * schema or a reference that could not be followed.
   */
  target: IOpenApiSchema | null;
  /** The declared model a `$ref` entry names, or `null` when it names none. */
  modelName: string | null;
  /** The entry's type. */
  type: TypeReference;
  /** The entry's JSON pointer, for its findings. */
  jsonPointer: string;
  /** The entry's position in its `oneOf` or `anyOf`, from 0. */
  index: number;
  /**
   * The name to fall back on before the `UnionVariant<n>` placeholder, as a title would be cased:
   * a webhook event's `event_types` key or `webhooks` entry name (F17); `null` for a `oneOf` or
   * `anyOf` entry.
   */
  fallbackName: string | null;
}
