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
  /** Variables to set on top of stainlex's own environment. Empty when none. */
  environment: Readonly<Record<string, string>>;
  /** How long it may run before it and every process it started are killed. */
  timeoutMs: number;
}
