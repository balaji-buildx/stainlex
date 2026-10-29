/**
 * A position inside the stainless config that a diagnostic is about.
 */
export interface IConfigLocation {
  /** The config file, as a POSIX path. */
  file: string;
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
  /** The dotted path to the key, for example `targets.typescript.edition`. */
  keyPath: string;
}
