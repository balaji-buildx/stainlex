import type { IGuessedOperation } from './i-guessed-operation.js';

/**
 * One resource `init` proposes: the operations that belong to it, and its nested resources.
 */
export interface IGuessedResource {
  /** The snake_case resource name. */
  name: string;
  /** The operations placed directly in this resource, in walk order. */
  operations: IGuessedOperation[];
  /** The nested resources, in the order the walk first met them. */
  subresources: IGuessedResource[];
}
