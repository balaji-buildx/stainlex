import { featureCommitTypes, firstVersion } from '../constants/release-commits.constant.js';
import { VersionBump } from '../enums/version-bump.enum.js';
import { VersioningStrategy } from '../enums/versioning-strategy.enum.js';
import { VersionInvalidException } from '../exceptions/version-invalid.exception.js';
import type { IBreakingChangeAcknowledgement } from '../interfaces/i-breaking-change-acknowledgement.js';
import type { IConventionalCommit } from '../interfaces/i-conventional-commit.js';
import type { ISemanticVersion } from '../interfaces/i-semantic-version.js';
import type { IVersionRules } from '../interfaces/i-version-rules.js';

/**
 * `X.Y.Z` with an optional `-preRelease` and `+build`; numbers have no leading zero (semver). Stricter
 * than release-please's unanchored `version.ts:17-18@ea20bc26`, which accepts leading zeros and
 * trailing text: UNCONFIRMED that every manifest value it accepts is also one this accepts.
 */
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([^+]+))?(?:\+(.+))?$/;

/** The last run of digits in a pre-release part, as release-please finds the counter (`prerelease.ts:38@ea20bc26`). */
const counterPattern = /(\d+)(?=\D*$)/;

/** A pre-release identifier made of digits only, which semver compares by value (semver 2.0.0 §11.4.1). */
const numericIdentifierPattern = /^\d+$/;

/**
 * Computes the next version from the current one and the commits since it (F38).
 *
 * @remarks
 * The rules are release-please's, reimplemented because release-please is not a dependency (ON-36)
 * and read from the source pinned by `test/reference/release-please-ea20bc26` (commit
 * `ea20bc261acd75149f0be90890bb9c90e681eea7` of `googleapis/release-please`, ON-43). The observed
 * Stainless repos name `stainless-api/release-please`, a fork that was not fetched, so any
 * difference of the fork is UNCONFIRMED. Citations below are `file:line@ea20bc26` under `src/`.
 */
export class VersionRulesService {
  /**
   * Resolves the version the next release carries.
   *
   * @param currentVersion - the manifest's version, or `null` when the repository has no manifest.
   * @param commits - the commits since the last release, as `ConventionalCommitService` lists them.
   * @param rules - the repository's release-please settings.
   * @returns the next version; `0.1.0-alpha.1` when there is no manifest, whatever the commits;
   *   `null` when no commit's type is one the changelog shows, so there is nothing to release.
   * @throws VersionInvalidException when `currentVersion` is not `X.Y.Z[-pre][+build]`.
   * @remarks
   * - A release exists only if the changelog would not be empty (the source decides this from the
   *   rendered changelog, `strategies/base.ts:331`; reading it as "a commit of a visible type is present"
   *   is an inference, UNCONFIRMED, because the preset that renders it is not pinned): a commit of a `changelogCommitTypes`
   *   type (`strategies/base.ts:331`, `:525`; `changelog-notes/default.ts:65-69`). Every commit in the
   *   range then counts toward the bump, hidden types included. Whether a breaking commit of a hidden
   *   type reaches the changelog through its breaking note is UNCONFIRMED (the preset that decides is
   *   not pinned); here it does not release by itself.
   * - The bump: a breaking commit bumps major, but minor before `1.0.0` under `bump-minor-pre-major`;
   *   else a `feat` bumps minor, but patch before `1.0.0` under `bump-patch-for-minor-pre-major`;
   *   else patch, for any other type (`versioning-strategies/default.ts:70-105`,
   *   `prerelease.ts:192-238`). F38 listed only `feat`, `fix` and `docs` as bumping; the source bumps
   *   patch for every type, and F38 carries a dated note.
   * - `versioning: prerelease`, on a pre-release version: a patch bump advances the counter; a minor
   *   bump does so only when patch is `0`, else it bumps minor and keeps the pre-release part; a major
   *   bump does so only when minor and patch are `0`, else it bumps major (`prerelease.ts:81-171`).
   *   The counter is the last run of digits, zero-padding kept, and `.1` is appended when there is none
   *   (`:58-76`). On a stable version it bumps as `default`, with `prerelease-type` as the new
   *   pre-release part when set (`:99-105`, `:132-138`, `:163-169`). With `prerelease: false` the
   *   pre-release and build parts are dropped from the result (`:239-246`).
   * - `versioning: default` bumps the numbers and keeps the pre-release and build parts
   *   (`versioning-strategy.ts:34-90`).
   * - A `Release-As` footer, which release-please honours (`versioning-strategies/default.ts:74-83`), is not read here.
   */
  resolveNextVersion(
    currentVersion: string | null,
    commits: readonly IConventionalCommit[],
    rules: IVersionRules,
  ): string | null {
    if (currentVersion === null) {
      return firstVersion;
    }
    const current = this.parseVersion(currentVersion);
    if (!commits.some((commit) => rules.changelogCommitTypes.includes(commit.type))) {
      return null;
    }
    const level = this.findBump(current, commits, rules);
    const bumped =
      rules.versioning === VersioningStrategy.prerelease
        ? this.bumpPrerelease(current, level, rules)
        : this.bumpNumbers(current, level);
    return this.formatVersion(bumped, rules);
  }

  /**
   * Lists the commits a version is computed from: a break F41 detected marks the release breaking even
   * when no commit message says so (F38 "Version rules", acceptance 5). The one place the release PR
   * and `release status` apply a detected break, so their next versions agree.
   *
   * @param commits - the commits since the last release, as written.
   * @param breaks - the breaks F41 detected between the last release and the head.
   * @returns the commits as written when no break is detected, else each marked breaking. Only the bump
   *   reads this list; the changelog is written from the commits as written.
   */
  applyDetectedBreaks<TCommit extends IConventionalCommit>(
    commits: readonly TCommit[],
    breaks: readonly IBreakingChangeAcknowledgement[],
  ): readonly TCommit[] {
    return breaks.length === 0
      ? commits
      : commits.map((commit) => ({ ...commit, isBreaking: true }));
  }

  /**
   * Tells whether a string is a version these rules can read and advance.
   *
   * @param version - the candidate, such as a version a person typed into a release PR's title.
   * @returns whether it is `X.Y.Z[-pre][+build]` with no leading zero.
   */
  isValidVersion(version: string): boolean {
    return versionPattern.test(version);
  }

  /**
   * Orders two versions by semver precedence (semver 2.0.0 §11): the numbers first; a pre-release
   * ranks below its stable version; pre-release identifiers compare one by one, numeric ones by
   * value and below alphanumeric ones, which compare by code unit; a shorter identifier list that
   * is a prefix ranks lower; the build part is ignored.
   *
   * @param left - a version.
   * @param right - another version.
   * @returns a negative number when `left` ranks lower, `0` when equal, positive when higher.
   * @throws VersionInvalidException when either is not `X.Y.Z[-pre][+build]`.
   */
  compareVersions(left: string, right: string): number {
    const [leftVersion, rightVersion] = [this.parseVersion(left), this.parseVersion(right)];
    const numberOrder =
      [
        leftVersion.major - rightVersion.major,
        leftVersion.minor - rightVersion.minor,
        leftVersion.patch - rightVersion.patch,
      ].find((difference) => difference !== 0) ?? 0;
    if (numberOrder !== 0 || leftVersion.preRelease === rightVersion.preRelease) {
      return numberOrder;
    }
    if (leftVersion.preRelease === null || rightVersion.preRelease === null) {
      return leftVersion.preRelease === null ? 1 : -1;
    }
    return this.comparePreReleases(
      leftVersion.preRelease.split('.'),
      rightVersion.preRelease.split('.'),
    );
  }

  /**
   * Orders two pre-release parts identifier by identifier (semver 2.0.0 §11.4).
   *
   * @param left - one part's identifiers.
   * @param right - the other part's identifiers.
   * @returns the sign of the first difference, or of the length difference when one is a prefix.
   */
  private comparePreReleases(left: readonly string[], right: readonly string[]): number {
    for (const [index, leftIdentifier] of left.entries()) {
      const rightIdentifier = right[index];
      if (rightIdentifier === undefined) {
        return 1;
      }
      const order = this.compareIdentifiers(leftIdentifier, rightIdentifier);
      if (order !== 0) {
        return order;
      }
    }
    return left.length - right.length;
  }

  /**
   * Orders two pre-release identifiers: numeric ones by value and below alphanumeric ones.
   *
   * @param left - one identifier.
   * @param right - the other.
   * @returns negative, `0` or positive.
   */
  private compareIdentifiers(left: string, right: string): number {
    const [isLeftNumeric, isRightNumeric] = [
      numericIdentifierPattern.test(left),
      numericIdentifierPattern.test(right),
    ];
    if (isLeftNumeric && isRightNumeric) {
      return Number(left) - Number(right);
    }
    if (isLeftNumeric !== isRightNumeric) {
      return isLeftNumeric ? -1 : 1;
    }
    if (left === right) {
      return 0;
    }
    return left < right ? -1 : 1;
  }

  /**
   * Picks the bump the commits ask for (`versioning-strategies/default.ts:70-105`).
   *
   * @param current - the current version.
   * @param commits - the commits since the last release.
   * @param rules - the repository's release-please settings.
   * @returns the bump.
   */
  private findBump(
    current: ISemanticVersion,
    commits: readonly IConventionalCommit[],
    rules: IVersionRules,
  ): VersionBump {
    const isPreMajor = current.major < 1;
    if (commits.some((commit) => commit.isBreaking)) {
      return isPreMajor && rules.bumpMinorPreMajor ? VersionBump.minor : VersionBump.major;
    }
    if (commits.some((commit) => featureCommitTypes.includes(commit.type))) {
      return isPreMajor && rules.bumpPatchForMinorPreMajor ? VersionBump.patch : VersionBump.minor;
    }
    return VersionBump.patch;
  }

  /**
   * Bumps the numbers and keeps the pre-release and build parts (`versioning-strategy.ts:34-90`).
   *
   * @param current - the current version.
   * @param bump - the bump.
   * @returns the bumped version.
   */
  private bumpNumbers(current: ISemanticVersion, bump: VersionBump): ISemanticVersion {
    if (bump === VersionBump.major) {
      return { ...current, major: current.major + 1, minor: 0, patch: 0 };
    }
    if (bump === VersionBump.minor) {
      return { ...current, minor: current.minor + 1, patch: 0 };
    }
    return { ...current, patch: current.patch + 1 };
  }

  /**
   * Bumps by the `prerelease` strategy (`prerelease.ts:81-171`).
   *
   * @param current - the current version.
   * @param bump - the bump.
   * @param rules - the repository's release-please settings.
   * @returns the bumped version.
   */
  private bumpPrerelease(
    current: ISemanticVersion,
    bump: VersionBump,
    rules: IVersionRules,
  ): ISemanticVersion {
    if (current.preRelease === null) {
      return { ...this.bumpNumbers(current, bump), preRelease: rules.prereleaseType };
    }
    const isCounterEnough =
      bump === VersionBump.patch ||
      (bump === VersionBump.minor && current.patch === 0) ||
      (bump === VersionBump.major && current.patch === 0 && current.minor === 0);
    return isCounterEnough
      ? { ...current, preRelease: this.advanceCounter(current.preRelease) }
      : this.bumpNumbers(current, bump);
  }

  /**
   * Advances a pre-release part's counter (`prerelease.ts:38`, `:58-76`).
   *
   * @param preRelease - the pre-release part, such as `alpha.9` or `beta01`.
   * @returns the part with its last run of digits plus one, keeping its width; `.1` appended
   *   when there is no digit.
   */
  private advanceCounter(preRelease: string): string {
    const match = counterPattern.exec(preRelease);
    if (match === null) {
      return `${preRelease}.1`;
    }
    const counter = match[1] ?? '';
    const next = String(Number(counter) + 1).padStart(counter.length, '0');
    return preRelease.replace(counterPattern, next);
  }

  /**
   * Reads a version string.
   *
   * @param version - `X.Y.Z`, optionally with `-preRelease` and `+build`.
   * @returns its parts.
   * @throws VersionInvalidException when it is not of that form, or a number has a leading zero.
   */
  private parseVersion(version: string): ISemanticVersion {
    const match = versionPattern.exec(version);
    if (match === null) {
      throw new VersionInvalidException(
        version,
        "expected 'X.Y.Z', 'X.Y.Z-pre' or 'X.Y.Z-pre+build'",
      );
    }
    const [, major = '', minor = '', patch = '', preRelease, build] = match;
    return {
      major: Number(major),
      minor: Number(minor),
      patch: Number(patch),
      preRelease: preRelease ?? null,
      build: build ?? null,
    };
  }

  /**
   * Writes a version, dropping the pre-release and build parts when `prerelease` is off under the
   * `prerelease` versioning (`prerelease.ts:239-246`).
   *
   * @param version - the bumped version.
   * @param rules - the repository's release-please settings.
   * @returns the version string.
   */
  private formatVersion(version: ISemanticVersion, rules: IVersionRules): string {
    const core = `${version.major}.${version.minor}.${version.patch}`;
    if (rules.versioning === VersioningStrategy.prerelease && !rules.prerelease) {
      return core;
    }
    const preReleasePart = version.preRelease === null ? '' : `-${version.preRelease}`;
    const buildPart = version.build === null ? '' : `+${version.build}`;
    return `${core}${preReleasePart}${buildPart}`;
  }
}
