import {
  bumpByCommitType,
  firstPrereleaseNumber,
  firstVersionCore,
} from '../constants/release-commits.constant.js';
import { VersionBump } from '../enums/version-bump.enum.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { VersionInvalidException } from '../exceptions/version-invalid.exception.js';
import type { IConventionalCommit } from '../interfaces/i-conventional-commit.js';
import type { ISemanticVersion } from '../interfaces/i-semantic-version.js';
import type { IVersionRules } from '../interfaces/i-version-rules.js';

/** `X.Y.Z`, or `X.Y.Z-word.N` for a pre-release; build metadata is not accepted. */
const versionPattern = /^(\d+)\.(\d+)\.(\d+)(?:-([A-Za-z]+)\.(\d+))?$/;

/** The bumps from the largest, so the largest one a set of commits asks for wins. */
const bumpsLargestFirst: readonly VersionBump[] = [
  VersionBump.major,
  VersionBump.minor,
  VersionBump.patch,
];

/**
 * Computes the next version from the current one and the commits since it (F38).
 *
 * @remarks
 * The rules are release-please's, reimplemented here because release-please is not a dependency
 * (ON-36). Each is read from the observed `release-please-config.json` fields
 * ([release workflow observed](../../../wiki/03-stainless-reference/release-workflow-observed-v1.md) §2):
 * `bump-minor-pre-major`, `bump-patch-for-minor-pre-major`, `versioning: prerelease`. The commit
 * types that bump, and the `1.0.0` threshold, are F38's.
 */
export class VersionRulesService {
  /**
   * Resolves the version the next release carries.
   *
   * @param currentVersion - the manifest's version, or `null` when the repository has no manifest.
   * @param commits - the commits since the last release.
   * @param rules - the repository's release-please settings.
   * @returns the next version; the first version (`0.1.0-alpha.1`) when there is no manifest,
   *   whatever the commits; `null` when the commits release nothing.
   * @throws VersionInvalidException when `currentVersion` is not `X.Y.Z` or `X.Y.Z-word.N`, or is a
   *   pre-release under the `default` versioning.
   * @remarks
   * With `versioning: prerelease`, a pre-release version's counter advances (`0.1.0-alpha.1` to
   * `0.1.0-alpha.2`) for any releasing commit, even a breaking one, and keeps its own word. A stable
   * version bumps by the commits: `feat` minor, `fix` and `docs` patch, a break major, but a break
   * before `1.0.0` bumps minor under `bump-minor-pre-major`, and a `feat` before `1.0.0` bumps patch
   * under `bump-patch-for-minor-pre-major`. That a stable version under `versioning: prerelease`
   * bumps like this, rather than starting a pre-release, is UNCONFIRMED: every observed repo that
   * is stable is on the same config.
   */
  resolveNextVersion(
    currentVersion: string | null,
    commits: readonly IConventionalCommit[],
    rules: IVersionRules,
  ): string | null {
    if (currentVersion === null) {
      return `${firstVersionCore}-${rules.prereleaseWord}.${firstPrereleaseNumber}`;
    }
    const current = this.parseVersion(currentVersion);
    const bump = this.findLargestBump(commits);
    if (bump === null) {
      return null;
    }
    if (current.prereleaseWord === null || current.prereleaseNumber === null) {
      return this.formatVersion(this.bumpStable(current, bump, rules));
    }
    if (rules.versioning !== VersioningStrategy.prerelease) {
      throw new VersionInvalidException(
        currentVersion,
        `a pre-release needs the 'prerelease' versioning, and this config says '${rules.versioning}'`,
      );
    }
    return this.formatVersion({ ...current, prereleaseNumber: current.prereleaseNumber + 1 });
  }

  /**
   * Finds the largest bump the commits ask for.
   *
   * @param commits - the commits since the last release.
   * @returns the bump, or `null` when no commit releases.
   */
  private findLargestBump(commits: readonly IConventionalCommit[]): VersionBump | null {
    const asked = new Set(
      commits.map((commit) =>
        commit.isBreaking ? VersionBump.major : bumpByCommitType[commit.type],
      ),
    );
    return bumpsLargestFirst.find((bump) => asked.has(bump)) ?? null;
  }

  /**
   * Bumps a stable version, applying the two pre-major rules.
   *
   * @param current - the stable version.
   * @param bump - the largest bump the commits ask for.
   * @param rules - the repository's release-please settings.
   * @returns the bumped version.
   */
  private bumpStable(
    current: ISemanticVersion,
    bump: VersionBump,
    rules: IVersionRules,
  ): ISemanticVersion {
    const isPreMajor = current.major === 0;
    if (bump === VersionBump.major && !(isPreMajor && rules.bumpMinorPreMajor)) {
      return { ...current, major: current.major + 1, minor: 0, patch: 0 };
    }
    if (bump === VersionBump.major) {
      return { ...current, minor: current.minor + 1, patch: 0 };
    }
    if (bump === VersionBump.minor && !(isPreMajor && rules.bumpPatchForMinorPreMajor)) {
      return { ...current, minor: current.minor + 1, patch: 0 };
    }
    return { ...current, patch: current.patch + 1 };
  }

  /**
   * Reads a version string.
   *
   * @param version - `X.Y.Z` or `X.Y.Z-word.N`.
   * @returns its numbers and pre-release part.
   * @throws VersionInvalidException when it is neither.
   */
  private parseVersion(version: string): ISemanticVersion {
    const match = versionPattern.exec(version);
    if (match === null) {
      throw new VersionInvalidException(version, "expected 'X.Y.Z' or 'X.Y.Z-word.N'");
    }
    const [, major = '', minor = '', patch = '', word, count] = match;
    return {
      major: Number(major),
      minor: Number(minor),
      patch: Number(patch),
      prereleaseWord: word ?? null,
      prereleaseNumber: count === undefined ? null : Number(count),
    };
  }

  /**
   * Writes a version as `X.Y.Z` or `X.Y.Z-word.N`.
   *
   * @param version - the version's parts.
   * @returns the version string.
   */
  private formatVersion(version: ISemanticVersion): string {
    const core = `${version.major}.${version.minor}.${version.patch}`;
    return version.prereleaseWord === null
      ? core
      : `${core}-${version.prereleaseWord}.${version.prereleaseNumber}`;
  }
}
