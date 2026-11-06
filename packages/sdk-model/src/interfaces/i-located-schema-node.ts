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
}
