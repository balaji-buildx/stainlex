import type { ModelSelectionSource } from '../enums/model-selection-source.enum.js';

/**
 * Which resources use each component schema, and which component schemas a resource's methods select.
 */
export interface IModelUsage {
  /** For each component name, the dotted paths of the resources whose operations reference it. */
  resourcePathsByComponent: Map<string, Set<string>>;
  /** For each component name a `retrieve` or `create` response selected, the first rule that did. */
  selectionByComponent: Map<string, ModelSelectionSource>;
}
