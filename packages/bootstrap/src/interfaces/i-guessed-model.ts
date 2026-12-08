import type { ModelSelectionSource } from '../enums/model-selection-source.enum.js';

/**
 * One model `init` proposes: a component schema, under a snake_case name.
 */
export interface IGuessedModel {
  /** The snake_case model name, unique within its resource (or among the shared models). */
  name: string;
  /** The component schema's name, for example `Account`. */
  componentName: string;
  /** The model's `$ref`, for example `#/components/schemas/Account`. */
  reference: string;
  /** The rule that declared the model. */
  source: ModelSelectionSource;
}
