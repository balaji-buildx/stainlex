/**
 * The object form of an `extra-files` entry: a JSON file whose `version` property release-please
 * rewrites. Observed once, in `isaacus-typescript` (`release-please-config.json:67-71@3c85fd3`),
 * as `{ type: "json", path: "packages/mcp-server/package.json", jsonpath: "$.version" }`.
 */
export interface IJsonExtraFile {
  /** `json`. */
  readonly type: 'json';
  /** The file's path from the repository root. */
  readonly path: string;
  /** Where the version is; `$.version` is the only value observed. */
  readonly jsonpath: '$.version';
}

/**
 * The object form of an `extra-files` entry for a TOML file, for a Python SDK's `pyproject.toml`
 * (task 597-P). release-please accepts `type: "toml"` with a `jsonpath` (`strategies/base.ts:448-454@ea20bc26`),
 * but its TOML updater is not pinned and no observed SDK lists one, so only the `[project]` table's
 * `version` key is supported (UNCONFIRMED against `GenericToml`).
 */
export interface ITomlExtraFile {
  /** `toml`. */
  readonly type: 'toml';
  /** The file's path from the repository root. */
  readonly path: string;
  /** The `[project]` table's `version` key, the only value supported. */
  readonly jsonpath: '$.project.version';
}

/**
 * One `extra-files` entry: a path whose marked lines carry the version (the string form, the one
 * every observed SDK uses), or a {@link IJsonExtraFile} or {@link ITomlExtraFile}.
 */
export type ReleaseExtraFile = string | IJsonExtraFile | ITomlExtraFile;
