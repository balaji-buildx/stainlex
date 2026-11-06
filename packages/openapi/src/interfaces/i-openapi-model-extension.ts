import type { IModelConfig } from '@stainlex/config';

/**
 * The object form of `x-stainless-model`: the model's `<resource>.<model>` path, plus any key a
 * `resources.<r>.models.<name>` object takes (F8).
 */
export interface IOpenApiModelExtension extends IModelConfig {
  /** Where the model is declared, as `<resource>.<model>`; `$shared.<model>` is allowed. */
  path?: string;
}
