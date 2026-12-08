/**
 * One real `kernel/hypeman` revision after the adopted `ebac6953`: the config and spec bytes the
 * Stainless generator would have read for it. One entry of `test/reference/hypeman-go/regenerations.json`
 * (M7 task 600), listed oldest first; task 641 replays the first ten as real regenerations.
 *
 * @remarks
 * Both files are read from `https://raw.githubusercontent.com/kernel/hypeman/<commit>/` at the paths
 * `stainless.yaml` and `openapi.yaml`. Each is pinned by MD5 (the hash `.stats.yml` uses, so a
 * regeneration can be tied to an SDK commit that records it) and by SHA-256 (the hash the fetcher checks).
 */
export interface IReferenceRegeneration {
  /** The full 40-character `kernel/hypeman` commit SHA. */
  commit: string;
  /** The commit's committer date, ISO 8601 UTC. */
  committedAt: string;
  /** The MD5 of `stainless.yaml` at the commit, lower-case hex. */
  configMd5: string;
  /** The SHA-256 of `stainless.yaml` at the commit, lower-case hex. */
  configSha256: string;
  /** The MD5 of `openapi.yaml` at the commit, lower-case hex. */
  specMd5: string;
  /** The SHA-256 of `openapi.yaml` at the commit, lower-case hex. */
  specSha256: string;
}
