import type { IStainlexCore } from '@stainlex/core';

import type { ExitCode } from '../enums/exit-code.enum.js';

/**
 * One command line's run, as the registered commands see it: the pipeline they call, where
 * stainlex was run, and the exit code the command decides.
 */
export interface ICommandRun {
  /** The pipeline, created once for the run. */
  stainlexCore: IStainlexCore;
  /** Where stainlex was run. */
  startDirectory: string;
  /** The exit code so far: `0` until a command or a thrown error sets it. */
  exitCode: ExitCode;
}
