/**
 * The program and arguments a check command runs: its toolchain already resolved.
 */
export interface IToolInvocation {
  /** The absolute path of the executable to start. */
  command: string;
  /** Its arguments, in order. */
  args: readonly string[];
}
