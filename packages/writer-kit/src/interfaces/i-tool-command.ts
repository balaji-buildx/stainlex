/**
 * One external program a generator component asks the caller to run: an executable and its
 * arguments, with no shell in between.
 *
 * @remarks
 * The declaring member says how `command` is resolved. A check command is a package bin specifier,
 * resolved from stainlex's own installation; a conformance driver's run command is an absolute script
 * path, run with `process.execPath`.
 */
export interface IToolCommand {
  /** The executable, as the declaring member specifies it. */
  command: string;
  /** The arguments, passed as an array so no shell quoting is involved. */
  args: readonly string[];
}
