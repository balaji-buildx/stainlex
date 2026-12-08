import type { ITestOmittedValue, ITestValueOmission } from '@stainlex/writer-kit';

import type { IPythonTestArgument } from './i-python-test-argument.js';

/**
 * The arguments of one generated test call (`PythonTestArgumentsService.listArguments`).
 */
export interface IPythonTestCall {
  /** The arguments, the positional one first, then the keyword ones, required first. */
  arguments: readonly IPythonTestArgument[];
  /** Whether the positional argument is written as a keyword: the method has another parameter. */
  isPositionalKeyword: boolean;
  /**
   * The optional parameters, and the optional entries inside a value, left out of the call because
   * they hold a value with no valid derivation (T11, D4), in the order met.
   */
  leftOut: readonly ITestValueOmission[];
  /**
   * The values with no valid derivation that no optional holder could leave out, so the call is not
   * written (T11, D4), with any operation skip (`TestValueFindingService.findOperationSkip`) first;
   * empty when the call is written.
   */
  blocking: readonly ITestOmittedValue[];
}
