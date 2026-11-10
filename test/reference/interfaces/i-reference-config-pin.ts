/**
 * A Stainless config pinned by URL for a fixture whose config repository declares no licence, so its
 * bytes can be read but never redistributed (ON-26).
 *
 * @remarks
 * The same fetch-only treatment as `specUrl`: `pnpm reference:fetch` downloads the file into the
 * git-ignored `test/reference/.cache/` and refuses it unless its SHA-256 and MD5 are the pinned ones.
 * Nothing is committed below the fixture directory but this record.
 */
export interface IReferenceConfigPin {
  /** The raw URL of the config at `commit`. */
  url: string;
  /** The commit of the config repository the URL names, recorded for provenance. */
  commit: string;
  /** The SHA-256 of the config bytes, as lower-case hex. */
  sha256: string;
  /** The MD5 of the config bytes, as lower-case hex: the SDK's `.stats.yml` `config_hash`. */
  md5: string;
  /** The config's file name below `test/reference/.cache/`. */
  cacheFile: string;
}
