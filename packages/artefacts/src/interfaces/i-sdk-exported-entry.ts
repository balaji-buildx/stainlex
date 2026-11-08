/** A root module or directory under a generated SDK's `src/` that its `exports` map names. */
export interface ISdkExportedEntry {
  /** The module's name without its extension, such as `pagination`, or the directory's, `core`. */
  name: string;
  /** `true` for a directory, which gets wildcard keys; `false` for a module. */
  isDirectory: boolean;
}
