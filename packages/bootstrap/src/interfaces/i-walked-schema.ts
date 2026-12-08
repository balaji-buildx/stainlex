import type { IOpenApiSchema } from '@stainlex/openapi';

/**
 * One component schema of the spec, in the order `init` walks them.
 */
export interface IWalkedSchema {
  /** The component name, for example `Account`. */
  name: string;
  schema: IOpenApiSchema;
}
