/**
 * The pinned public spec the benchmark runs on, as `benchmark-reference.json` records it.
 */
export interface IBenchmarkReference {
  /** The repository the spec is published in. */
  repository: string;
  /** The full commit hash the spec is pinned to. */
  commit: string;
  /** Where the spec is downloaded from: the pinned commit's raw file. */
  specUrl: string;
  /** The SHA-256 the downloaded spec must have, in lower-case hex. */
  specSha256: string;
  /** The spec's size in bytes. */
  specSizeBytes: number;
  /** The spec's file name in the git-ignored `.cache/`. */
  specCacheFile: string;
  /** The spec repository's licence, as an SPDX identifier. */
  licence: string;
  /** The copyright notice the licence requires to be kept with any copy. */
  copyright: string;
  /** Where the licence text is downloaded from. */
  licenceUrl: string;
  /** The SHA-256 the licence text must have, in lower-case hex. */
  licenceSha256: string;
  /** The licence text's file name in `.cache/`, kept beside the spec. */
  licenceCacheFile: string;
}
