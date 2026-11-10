import type { IGuessedOperation } from './i-guessed-operation.js';
import type { IWalkedOperation } from './i-walked-operation.js';
import type { IGuessedResource } from './i-guessed-resource.js';

/**
 * The resource tree `init` proposes for a spec.
 */
export interface IResourceGuess {
  /** The top-level resources, in the order the walk first met them (stainlex choice). */
  resources: IGuessedResource[];
  /** Operations with neither a literal path segment nor a tag: top-level methods (stainlex choice). */
  topLevelOperations: IGuessedOperation[];
  /**
   * The operations whose only response is `default`, in walk order (stainlex choice, F9 note
   * 2026-11-11). They have no success response to type, so binding one raises
   * `Response/OnlyDefaultResponse` (Error); they are left out of the tree, and the emitter lists them
   * in `unspecified_endpoints` instead.
   */
  unspecifiedOperations: IWalkedOperation[];
}
