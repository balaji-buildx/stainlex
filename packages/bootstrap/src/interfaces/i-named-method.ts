import type { IGuessedOperation } from './i-guessed-operation.js';

/**
 * An operation with the method name `init` proposes for it.
 */
export interface INamedMethod {
  /** The snake_case method name, unique within its resource (or among the top-level methods). */
  name: string;
  /** The operation the method calls. */
  operation: IGuessedOperation;
}
