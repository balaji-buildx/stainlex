import type { IReleaseFileFormat } from '../interfaces/i-release-file-format.js';

/** The release-please config's file name, at the repository root. */
export const releaseConfigFileName = 'release-please-config.json';

/** The release-please manifest's file name, at the repository root. */
export const releaseManifestFileName = '.release-please-manifest.json';

/** The package path of a single-package repository, the only shape the observed Stainless SDKs have. */
export const rootPackagePath = '.';

/**
 * The layout of the files a new repository gets: two-space indentation, as in every observed
 * Stainless SDK, and no trailing newline, as in the majority (release workflow observed, §2).
 * UNCONFIRMED which of the two newline shapes Stainless writes for a new repository.
 */
export const defaultReleaseFileFormat: IReleaseFileFormat = {
  indent: '  ',
  trailingNewline: false,
};

/** The `release-type` values observed in a Stainless-origin config (release workflow observed, §2). */
export const supportedReleaseTypes: readonly string[] = ['python', 'node', 'go'];

/** The `versioning` value observed in every Stainless-origin config. */
export const supportedVersioning = 'prerelease';

/** The one `type` of an object `extra-files` entry observed (`isaacus-typescript`, `:67-71@3c85fd3`). */
export const jsonExtraFileType = 'json' as const;

/** The one `jsonpath` observed for a `json` `extra-files` entry. */
export const versionJsonPath = '$.version' as const;

/** The `type` of an object `extra-files` entry for `pyproject.toml` (task 597-P, UNCONFIRMED against release-please's unpinned `GenericToml`). */
export const tomlExtraFileType = 'toml' as const;

/** The one `jsonpath` supported for a `toml` entry: the `[project]` table's `version`. */
export const tomlVersionPath = '$.project.version' as const;

/** The line that opens the `[project]` table, with an optional trailing comment. */
export const projectTablePattern = /^\s*\[project\]\s*(?:#.*)?$/;

/** A `version = "…"` line: the text up to the opening quote, then the value. */
export const tomlVersionLinePattern = /^(?<before>\s*version\s*=\s*")(?<value>[^"]*)"/;

/**
 * The extensions release-please treats as structured files when an `extra-files` entry is a bare
 * string: it updates the `version` property as well as the marked lines
 * (`strategies/base.ts:477-512@ea20bc26`). No observed SDK lists such a file, so those entries are
 * refused, not guessed.
 *
 * @remarks
 * `.yml` is not listed: `anthropic-sdk-go` names `.github/workflows/create-releases.yml` as a string
 * (`release-please-config.json:63-67@80df704`), which release-please also treats as YAML
 * (`strategies/base.ts:486-494@ea20bc26`). Its version sits in a marked block, and the YAML updater
 * changes nothing in a file with no root `version` string (`updaters/generic-yaml.ts:63-79@ea20bc26`);
 * a `.yml` with one is refused instead, as that updater would reformat it. `.yaml` is refused: the
 * source treats it alike, and none is observed.
 */
export const structuredExtraFileExtensions: readonly string[] = ['.json', '.yaml', '.toml', '.xml'];

/**
 * The first version number in a line or a value: `X.Y.Z` with an optional `-pre.release` and
 * `+build` (`updaters/generic.ts:19-20@ea20bc26`, `updaters/generic-json.ts:21-22@ea20bc26`). Not
 * global: only the first match is replaced, and a `v` before it stays.
 */
export const versionPattern = /\d+\.\d+\.\d+(?:-[\w.]+)?(?:\+[-\w.]+)?/;

/** A marker on one line, and its scope (`updaters/generic.ts:23-24@ea20bc26`). */
export const inlineMarkerPattern =
  /x-release-please-(?<scope>major|minor|patch|version-date|version|date)/;

/** The line that opens a block, with its scope (`updaters/generic.ts:25-26@ea20bc26`). */
export const blockStartPattern =
  /x-release-please-start-(?<scope>major|minor|patch|version-date|version|date)/;

/** The text of the line that closes a block (`updaters/generic.ts:27@ea20bc26`). */
export const blockEndMarker = 'x-release-please-end';

/**
 * The one marker scope whose lines are rewritten: the others are not observed in any pinned SDK, and
 * `date` and `version-date` need a clock. Lines in those scopes are left unchanged, which is
 * UNCONFIRMED against a Stainless SDK that uses one (upstream also rewrites the version on a
 * `version-date` line, `updaters/generic.ts:129-136@ea20bc26`).
 */
export const versionScope = 'version';

/** The line that opens the `[tool.poetry]` table, with an optional trailing comment. */
export const poetryTablePattern = /^\s*\[tool\.poetry\]\s*(?:#.*)?$/;
