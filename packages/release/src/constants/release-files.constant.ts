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
export const jsonExtraFileType = 'json';

/** The one `jsonpath` observed for a `json` `extra-files` entry. */
export const versionJsonPath = '$.version';

/**
 * The extensions release-please treats as structured files when an `extra-files` entry is a bare
 * string: it updates the `version` property as well as the marked lines
 * (`strategies/base.ts:477-512@ea20bc26`). No observed SDK lists such a file, so those entries are
 * refused, not guessed.
 *
 * @remarks
 * `.yml` is not listed: `anthropic-sdk-go` names `.github/workflows/create-releases.yml` as a string
 * (`release-please-config.json:63-67@80df704`), which release-please also treats as YAML
 * (`strategies/base.ts:486-494@ea20bc26`). Its version sits in a marked block, so the marked-line
 * rewrite is the observed form; what the YAML half does to that file is UNCONFIRMED (its updater is
 * not pinned). `.yaml` is refused: the source treats it alike, and none is observed.
 */
export const structuredExtraFileExtensions: readonly string[] = ['.json', '.yaml', '.toml', '.xml'];

/** The marker on a line whose version is the package's (`x-release-please-version`, observed in `_version.py`). */
export const lineVersionMarker = 'x-release-please-version';

/** The line that opens a block whose versions are the package's (observed in `README.md`). */
export const blockStartMarker = 'x-release-please-start-version';

/** The line that closes a block opened by {@link blockStartMarker}. */
export const blockEndMarker = 'x-release-please-end';
