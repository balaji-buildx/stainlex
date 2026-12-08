/**
 * The repository a customer cloned the config from, so the check can see the config's history (X1).
 */
export interface IExportConfigRepository {
  /** The repository's directory. */
  path: string;
  /** The config file's POSIX path from the repository's root. */
  filePath: string;
}
