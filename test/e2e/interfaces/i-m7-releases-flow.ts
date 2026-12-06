import type { IPackageJson } from './i-package-json.js';

/**
 * The shapes of success criterion 7 against the fakes on adopted fixtures (M7 task 644).
 */

/** What one adopted fixture's spec change did, from adoption to the release tag. */
export interface IM7AdoptedRelease {
  /** The fixture. */
  readonly fixtureId: string;
  /** `stainlex adopt --push`'s exit code. */
  readonly adoptionExitCode: number;
  /** The manifest's root version on `next` after the adoption PR merged. */
  readonly adoptedVersion: string;
  /** The `build` mode's failure on the spec change, or `null`. */
  readonly buildError: string | null;
  /** `generated` and `next` on the mirror before the spec change's build. */
  readonly tipsBefore: readonly string[];
  /** `generated` and `next` on the mirror after it. */
  readonly tipsAfter: readonly string[];
  /** The newest `Stainlex-Generated-Commit` trailer on `next`'s first-parent history after the build. */
  readonly nextGeneratedTrailer: string;
  /** The files of `generated` that name the spec change's new path. */
  readonly changedFiles: readonly string[];
  /** The release PR's title on the push to `next`, or `null` when none opened. */
  readonly releasePullTitle: string | null;
  /** The version the release PR chose. */
  readonly version: string;
  /** The release mode's failures (push, then merged PR); `null` where a run succeeded. */
  readonly releaseErrors: ReadonlyArray<string | null>;
  /** The release PR's merge commit on the release branch. */
  readonly mergeCommit: string;
  /** The commit the release tag names on the mirror. */
  readonly tagCommit: string;
  /** The tags of the forge's releases. */
  readonly releaseTags: readonly string[];
  /** A clone of the mirror at the release tag: the released tree. */
  readonly releasedTree: string;
}

/** What a registry fake served after the released tree's publish step ran against it. */
export interface IM7Publication {
  /** The package name the released tree declares. */
  readonly name: string;
  /** The version the released tree declares. */
  readonly releasedVersion: string;
  /** The publish step's exit code, `null` when it was killed. */
  readonly exitCode: number | null;
  /** The publish step's output, for a failure message. */
  readonly output: string;
  /** What the fake answered over HTTP afterwards: npm versions, PyPI file names, or Go versions. */
  readonly served: readonly string[];
  /** How many requests the fake received. */
  readonly requestCount: number;
  /** The released tree's committed files that name the spec change's new path. */
  readonly changedFiles: readonly string[];
}

/** The packument's versions, as the fake npm registry serves them. */
export interface IM7ServedPackument {
  /**
   * Each version's manifest, keyed by version. A `Record` of a typed interface: the project's lint
   * (`consistent-indexed-object-style`) refuses an index signature, and the values are typed.
   */
  readonly versions: Readonly<Record<string, IPackageJson>>;
}

/** The fields of `go mod download -json` the Go leg reads. */
export interface IM7GoDownload {
  readonly Path: string;
  readonly Version: string;
}
