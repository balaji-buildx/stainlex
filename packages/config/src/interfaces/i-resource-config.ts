import type { IMethodConfig } from './i-method-config.js';
import type { IModelConfig } from './i-model-config.js';

/**
 * One `resources.<name>` entry of `stainless.yml`, as far as the SDK model reads it.
 *
 * @remarks
 * Each map keeps the user's source order only in the config document's key positions, not in this
 * object (an integer-like key would be reordered by JavaScript), so readers take their order from
 * `IKeyPositionIndex.keyPaths()` and look values up here by name.
 */
export interface IResourceConfig {
  /** Declared models by snake_case name: a schema reference, or the object form (F7). */
  readonly models?: Record<string, string | IModelConfig>;
  /** Methods by snake_case name: the shorthand `"<verb> <path>"`, or the object form (F6). */
  readonly methods?: Record<string, string | IMethodConfig>;
  /** `true` drops this resource and its ancestors from its inferred type names (F7). */
  readonly standalone_api?: boolean;
  /** Keeps (`true`) or drops (`false`) ancestor resource names in its inferred type names (F7). */
  readonly use_namespace_in_type_names?: boolean;
}
