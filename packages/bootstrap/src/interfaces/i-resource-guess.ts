import type { IGuessedOperation } from './i-guessed-operation.js';
import type { IGuessedResource } from './i-guessed-resource.js';

/**
 * The resource tree `init` proposes for a spec.
 */
export interface IResourceGuess {
  /** The top-level resources, in the order the walk first met them (stainlex choice). */
  resources: IGuessedResource[];
  /** Operations with neither a literal path segment nor a tag: top-level methods (stainlex choice). */
  topLevelOperations: IGuessedOperation[];
}
