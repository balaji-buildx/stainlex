/**
 * One child process to run to completion, within a time limit.
 */
export interface IChildProcessRequest {
  /** The executable, for example `process.execPath`. Run directly, never through a shell. */
  command: string;
  /** Its arguments. */
  args: readonly string[];
  /** Its working directory. */
  cwd: string;
  /**
   * Variables to set on top of stainlex's own environment, or, when `isEnvironmentIsolated`, on top
   * of only the few variables every child needs. Empty when none.
   */
  environment: Readonly<Record<string, string>>;
  /** How long it may run before it and every process it started are killed. */
  timeoutMs: number;
  /**
   * The most characters kept of each of stdout, stderr and their combination, from the end. Output
   * is never held in full: a caller that needs a complete result reads it from a file the command
   * writes, or states a cap large enough for it.
   */
  outputLimitChars: number;
  /**
   * Whether the child gets `environment` plus only `PATH`, `SYSTEMROOT`, `TEMP` and `TMP` from
   * stainlex's own environment, instead of all of it (D70 layer 4). A conformance driver is
   * isolated; a check command is not.
   */
  isEnvironmentIsolated: boolean;
  /**
   * Text written to the child's standard input before it is closed, for a command that reads a
   * patch or a list from it. Absent when the child reads nothing: it then gets no standard input at
   * all (the null device).
   */
  stdin?: string;
}
