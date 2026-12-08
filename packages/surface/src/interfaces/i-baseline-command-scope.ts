/**
 * What a scratch tree adds to every check command that runs in it: the arguments and variables that
 * point the tool at that tree's own SDK and interpreter.
 */
export interface IBaselineCommandScope {
  /** Arguments appended after each command's own, such as pyright's `--pythonpath <interpreter>`. */
  readonly extraArgs: readonly string[];
  /** Variables each command runs with, such as the tree's import root on `PYTHONPATH`. */
  readonly environment: Readonly<Record<string, string>>;
}
