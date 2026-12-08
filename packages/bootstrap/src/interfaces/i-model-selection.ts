import type { ModelSelectionSource } from '../enums/model-selection-source.enum.js';

/**
 * The component schema a resource's `retrieve` or `create` response names, and which of the two did.
 */
export interface IModelSelection {
  /** The component schema's name, for example `Account`. */
  componentName: string;
  /** `retrieveResponse` or `createResponse`. */
  source: ModelSelectionSource;
}
