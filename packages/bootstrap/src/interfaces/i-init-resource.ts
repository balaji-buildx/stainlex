import type { IMethodConfig } from '@stainlex/config';

/**
 * One `resources.<name>` entry `init` writes, as far as it writes one: the keys of `IResourceConfig`
 * it uses, with each name-keyed map as an ordered map.
 */
export interface IInitResource {
  /** The declared models by name, each a schema reference (F7). */
  models?: ReadonlyMap<string, string>;
  /** The methods by name: the shorthand `"<verb> <path>"`, or the object form (F6). */
  methods?: ReadonlyMap<string, string | IMethodConfig>;
  /** The nested resources by name, each of this same shape. */
  subresources?: ReadonlyMap<string, IInitResource>;
}
