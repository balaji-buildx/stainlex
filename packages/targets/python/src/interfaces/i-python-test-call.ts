import type { IPythonTestArgument } from './i-python-test-argument.js';

/**
 * The arguments of one generated test call (`PythonTestArgumentsService.listArguments`).
 */
export interface IPythonTestCall {
  /** The arguments, the positional one first, then the keyword ones, required first. */
  arguments: readonly IPythonTestArgument[];
  /** Whether the positional argument is written as a keyword: the method has another parameter. */
  isPositionalKeyword: boolean;
  /** A required parameter no value is derived for, which leaves the method untested; else `null`. */
  missingRequiredName: string | null;
  /** The first value that needs a rule not derived yet (ON-67), naming it; `null` for none. */
  refusal: string | null;
}
