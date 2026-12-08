/**
 * One mirror under check: where it is, and how the report names it.
 */
export interface IExportRepository {
  /** The mirror's directory, as git reads it. */
  path: string;
  /** The path as the report prints it: relative to the workspace root, POSIX-separated. */
  label: string;
}
