import type { IGuessedModel } from './i-guessed-model.js';
import type { IModelResource } from './i-model-resource.js';

/**
 * The models `init` proposes for a spec.
 */
export interface IModelGuess {
  /** The top-level resources, mirroring the method guess, each with its models. */
  resources: IModelResource[];
  /** The models two or more resources use, for `resources.$shared.models`, in component-name order. */
  shared: IGuessedModel[];
}
