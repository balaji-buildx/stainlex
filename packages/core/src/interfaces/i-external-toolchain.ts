/**
 * How one toolchain that lives on the user's machine is found and, when it is missing, what to tell
 * the user.
 */
export interface IExternalToolchain {
  /** The name of the program, for the message, such as `uv`. */
  tool: string;
  /**
   * The program names tried in `PATH` order, without a Windows extension. Absent for `npm`, which
   * is never searched on `PATH`: its CLI script is found beside the running Node
   * (`npmCliScriptPaths`).
   */
  executableNames?: readonly string[];
  /** The environment variable that names the executable and wins over `PATH`. */
  environmentVariable: string;
  /** What the user can do to install the program, worded for the message. */
  installHint: string;
}
