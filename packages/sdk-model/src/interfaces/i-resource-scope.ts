import type { IResourceConfig } from '@stainlex/config';

/**
 * One resource of the tree, resolved for mapping its methods: where it sits in the config, its
 * config, and what its methods inherit from it (F6).
 */
export interface IResourceScope {
  /**
   * The config key tokens of the resource, for example
   * `['resources', 'accounts', 'subresources', 'cards']`.
   */
  keyTokens: readonly string[];
  /** The resource's config, or `undefined` for an entry with no value. */
  config: IResourceConfig | undefined;
  /** The prefix of its methods' inferred type names (F7); `''` for `$client`. */
  typePrefix: string;
  /** The targets the resource is excluded from, which each of its methods inherits. */
  excludedTargets: readonly string[];
}
