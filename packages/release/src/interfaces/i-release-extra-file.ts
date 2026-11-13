/**
 * The object form of an `extra-files` entry: a JSON file whose `version` property release-please
 * rewrites. Observed once, in `isaacus-typescript` (`release-please-config.json:67-71@3c85fd3`),
 * as `{ type: "json", path: "packages/mcp-server/package.json", jsonpath: "$.version" }`.
 */
export interface IJsonExtraFile {
  /** `json`, the only object type observed. */
  readonly type: 'json';
  /** The file's path from the repository root. */
  readonly path: string;
  /** Where the version is; `$.version` is the only value observed. */
  readonly jsonpath: string;
}

/**
 * One `extra-files` entry: a path whose marked lines carry the version (the string form, the one
 * every observed SDK uses), or a {@link IJsonExtraFile}.
 */
export type ReleaseExtraFile = string | IJsonExtraFile;
