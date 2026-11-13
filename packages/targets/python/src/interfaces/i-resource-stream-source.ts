import type { IPythonArgument } from './i-python-argument.js';
import type { IPythonTypeScope } from './i-python-type-scope.js';

/**
 * What a method's stream is read from besides the method: its arguments, already read.
 */
export interface IResourceStreamSource {
  /** The positional path arguments. */
  pathArgumentNames: readonly string[];
  /** The keyword-only arguments, the required ones first. */
  keywordArguments: readonly IPythonArgument[];
  /** The argument scope: the written models and the subject named on a refusal. */
  scope: IPythonTypeScope;
}
