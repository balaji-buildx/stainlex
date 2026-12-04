import type { StainlessTestLayout } from './stainless-test-layout.js';
import type { StainlessTestSdk } from './stainless-test-sdk.js';

/**
 * What `buildStainlessRepository` builds. Every field has a default, so a caller names only what
 * it varies.
 */
export interface IStainlessRepoOptions {
  /** The name of the account that authors every `generated` commit. */
  readonly botName: string;
  /** The email of the account that authors every `generated` commit. */
  readonly botEmail: string;
  /** The integrated branch: `next` once a production repo was linked, `main` before. */
  readonly integratedBranch: string;
  /** Whether the repository has a `generated` branch at all. */
  readonly hasGeneratedBranch: boolean;
  /** How many `generated` commits there are, the first of them the root. At least 2. */
  readonly generatedCommitCount: number;
  /** How many of the newest `generated` commits are left off the integrated branch. */
  readonly unintegratedCommitCount: number;
  /** The version `.release-please-manifest.json` records, or `null` to write no release files. */
  readonly manifestVersion: string | null;
  /** The tag on the integrated tip, or `null` for a repository with no tags. */
  readonly releaseTag: string | null;
  /** Whether `api.md` is committed. */
  readonly hasApiReference: boolean;
  /** Whether a `tests` directory is committed. */
  readonly hasTestsDirectory: boolean;
  /** Which adoption layout the files take (repo adoption §1), or `null` for none of its files. */
  readonly layout: StainlessTestLayout | null;
  /** Branches created at the integrated tip, such as `codegen/castiron/main`. */
  readonly extraBranches: readonly string[];
  /** The SDK language of the generated files: `typescript` by default, or `go`. */
  readonly sdk: StainlessTestSdk;
  /** Each further file's path and content on `generated`'s root commit, such as a `.stats.yml` with real hashes. */
  readonly generatedExtraFiles: ReadonlyArray<readonly [string, string]>;
  /** Each further file's path and content in the customer's custom-code commit on the integrated branch. */
  readonly customerExtraFiles: ReadonlyArray<readonly [string, string]>;
}
