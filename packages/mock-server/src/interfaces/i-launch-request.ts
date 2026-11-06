/**
 * One long-running process to start, such as the mock server, which runs until it is stopped.
 */
export interface ILaunchRequest {
  /** The executable, for example `process.execPath`. Run directly, never through a shell. */
  command: string;
  /** Its arguments. */
  args: readonly string[];
  /** Its working directory. */
  cwd: string;
  /** Variables to set on top of stainlex's own environment. Empty when none. */
  environment: Readonly<Record<string, string>>;
}
