import type { IOpenApiSchema } from '@stainlex/openapi';

/**
 * A model declared under `resources.<r>.models`, with the schema its reference resolved to.
 */
export interface IDeclaredModel {
  /** The type name, PascalCase, for example `Account`. */
  name: string;
  /** The snake_case name of the resource that declares it, for example `accounts`. */
  resourceName: string;
  /** The canonical schema reference, for example `#/components/schemas/Account`. */
  reference: string;
  /** The schema at the end of the reference's chain: never itself a bare `$ref`. */
  schema: IOpenApiSchema;
}
