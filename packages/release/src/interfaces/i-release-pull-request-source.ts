import type { IOutputFile } from '@stainlex/writer-kit';

import type { IBreakingChangeAcknowledgement } from './i-breaking-change-acknowledgement.js';
import type { IChangelogCommit } from './i-changelog-commit.js';
import type { IReleaseConfig } from './i-release-config.js';
import type { IReleaseManifest } from './i-release-manifest.js';

/** What a release PR is derived from: the repository's release files and the commits on `next` (F38). */
export interface IReleasePullRequestSource {
  /** `release-please-config.json`, as `ReleaseConfigService` read it. */
  readonly config: IReleaseConfig;
  /** `.release-please-manifest.json`, or `null` when the repository has none (the first release). */
  readonly manifest: IReleaseManifest | null;
  /**
   * The `next` commit the commits were listed up to and the head branch is built from, recorded in
   * the PR body's hidden line so the run after the release starts from it.
   */
  readonly sourceCommit: string;
  /** The commits on `next` since the last release, in history order. */
  readonly commits: readonly IChangelogCommit[];
  /** The breaks F41 found, each with its reason, listed after the changelog section. */
  readonly breaks: readonly IBreakingChangeAcknowledgement[];
  /**
   * The release branch the PR merges into: `targets.<lang>.publish.release.branch`, else the
   * `#branch` of `production_repo`, else `main` (F38), resolved by the caller.
   */
  readonly releaseBranch: string;
  /** Every branch on the remote, by name, so an existing `release-please--branches--*` branch is reused. */
  readonly remoteBranches: readonly string[];
  /** `codeflow.reviewers`: the user names asked to review a newly opened PR. */
  readonly reviewers: readonly string[];
  /** The repository's web address, with no trailing slash, for the changelog's links. */
  readonly repositoryUrl: string;
  /** The current `CHANGELOG.md`, or `null` when the repository has none. */
  readonly changelog: string | null;
  /**
   * The current content of each file the config's `extra-files` lists, by its path. A listed file
   * absent here raises `Release/ExtraFileMissing` (Error) and nothing is planned; a file here that
   * the config does not list raises `Release/ExtraFileNotListed` (Note) and is left out.
   */
  readonly extraFiles: readonly IOutputFile[];
  /**
   * The current content of each file the `release-type` bumps with no `extra-files` entry that the
   * repository holds (task 597-Q), by its path: the paths `ImplicitVersionFilesService.listCandidatePaths`
   * lists, and for `python` every `version.py`. A path the release type does not bump is ignored; a
   * file absent here is skipped, as release-please skips one the repository lacks.
   */
  readonly implicitFiles: readonly IOutputFile[];
}
