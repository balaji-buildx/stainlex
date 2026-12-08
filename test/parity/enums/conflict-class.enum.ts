/**
 * The class a conflicted path falls into in the D15 measurement (task 643): the commonly edited
 * files D15 asks whether matching the structure of reduces conflict PRs, plus the rest.
 */
export enum ConflictClass {
  /** The repository's root `README.md`: conflicts are counted per file, not per section. */
  readmeSections = 'readmeSections',
  /** A file under `lib/` or `src/lib/`. */
  lib = 'lib',
  /** A file under `examples/`. */
  examples = 'examples',
  /** A file under `scripts/`. */
  scripts = 'scripts',
  /** Any other path. */
  other = 'other',
}
