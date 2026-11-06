import type { OpenApiSchemaNode } from '@stainlex/openapi';

/**
 * A schema node with where it sits in the spec, for a union built from schemas that are not one
 * `oneOf` list, such as the request bodies of a webhook-unwrap method's operations (F17).
 */
export interface ILocatedSchemaNode {
  /** The schema as the spec writes it: a `$ref`, an inline schema or a boolean schema. */
  node: OpenApiSchemaNode;
  /** The JSON pointer segments of where it sits, which locate its findings. */
  location: readonly string[];
  /**
   * The variant's name when no model, `x-stainless-variantName`, title or ref name gives one, cased
   * as a title is: a webhook event's `event_types` key, else its `webhooks` entry name (F17).
   */
  fallbackName: string;
}
