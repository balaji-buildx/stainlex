/**
 * What the identifier scan found in one script.
 */
export interface IScriptScan {
  /** Whether the text parsed as JavaScript; when `false`, `freeGlobals` is empty. */
  isParsed: boolean;
  /** The names read but never declared in the script, in first-use order. */
  freeGlobals: string[];
}
