import type { IToolCommand } from '@stainlex/writer-kit';

import type { IDriverInput } from './i-driver-input.js';

/**
 * One run of a target's conformance driver for one scenario (unconfirmed name).
 */
export interface IDriverRunRequest {
  /** The fixture root the driver runs in, as an absolute operating-system path. */
  directory: string;
  /**
   * The scenario's key, `<row>--<id>`, unique within a run: the runner names the run's input and
   * report files after it.
   */
  runKey: string;
  /**
   * The JS runtime that runs the driver script, as an absolute path to an existing executable file,
   * never a command name; the runner defaults it to `process.execPath`.
   */
  executable: string;
  /** The driver's run command, from `IConformanceDriver.runCommand`. */
  command: IToolCommand;
  /** What the runner writes to the input file the driver reads. */
  input: IDriverInput;
  /** The driver's environment, exactly; nothing else reaches it. */
  environment: Record<string, string>;
  /** How long the driver may run before it is killed. */
  timeoutMs: number;
}
