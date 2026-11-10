import type { IGuessedModel } from './i-guessed-model.js';

/**
 * Where the declared models have been put so far: under the resource that owns each, or shared.
 */
export interface IModelPlacement {
  /** For each resource's dotted path, the models declared under it. */
  modelsByResourcePath: Map<string, IGuessedModel[]>;
  /** The models two or more resources use. */
  shared: IGuessedModel[];
}
