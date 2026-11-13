import type { IJsonExtraFile } from '@stainlex/release';

/**
 * The changelog, a release-managed path that stainlex never rewrites (repo adoption §4): T1 keeps
 * G0's copy.
 */
export const changelogPath = 'CHANGELOG.md';

/**
 * The version field of a `release-type: node` package manifest, rewritten the way an object
 * `extra-files` entry is (release workflow observed §2). Treating `package.json` this way is
 * stainlex's reading of "the version field of the package manifest" (repo adoption §4), UNCONFIRMED.
 */
export const nodePackageManifest: IJsonExtraFile = {
  type: 'json',
  path: 'package.json',
  jsonpath: '$.version',
};

/**
 * The package manifest of a `release-type: python` package, whose `[project]` table's `version`
 * is the version field (repo adoption §4). The rewrite is stainlex's own, UNCONFIRMED.
 */
export const pythonPackageManifestPath = 'pyproject.toml';

/** The table of `pyproject.toml` that holds the version. */
export const pythonProjectTable = '[project]';

/** A `version = "<version>"` line: the text before the version, then the closing quote and the rest. */
export const pythonVersionLinePattern = /^(version\s*=\s*")[^"]*(".*)$/;
