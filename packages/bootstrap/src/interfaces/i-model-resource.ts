import type { IGuessedModel } from './i-guessed-model.js';

/**
 * One resource `init` proposes, with the models it declares.
 */
export interface IModelResource {
  /** The snake_case resource name. */
  name: string;
  /** The models declared under this resource, in component-name order. */
  models: IGuessedModel[];
  /** The nested resources, in the order the method guess listed them. */
  subresources: IModelResource[];
}
