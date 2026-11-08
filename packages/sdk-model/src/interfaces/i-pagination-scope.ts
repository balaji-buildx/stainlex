import type { IModelDefinition } from './i-model-definition.js';
import type { IPaginationSchemeModel } from './i-pagination-scheme-model.js';
import type { ISdkModelBuildContext } from './i-sdk-model-build-context.js';

/** What deciding one build's paginated methods shares across the tree (F13). */
export interface IPaginationScope {
  /** The checked schemes, in config order. */
  schemes: readonly IPaginationSchemeModel[];
  /** The declared models, for model-typed responses and items. */
  models: readonly IModelDefinition[];
  /** The config, the spec-declared methods and the collector. */
  context: ISdkModelBuildContext;
  /** Whether `Pagination/NotConfigured` was raised, so the build raises it once. */
  isNotConfiguredReported: boolean;
  /**
   * The scheme that first claimed each page alias name in each resource, keyed by the resource's
   * key path and the name, so one name stands for one scheme in one file.
   */
  pageAliasSchemes: Map<string, string>;
}
