import type { IPinnedDownload } from '../../parity/interfaces/i-pinned-download.js';

/**
 * What pinning a source reads: the commit's tree listing and every kept file, none stored yet.
 */
export interface IPinnedSourceListing {
  /** The tree listing's raw bytes, which `pnpm parity:fetch` keeps in its cache. */
  listingBytes: Uint8Array;
  /** The kept files with their bytes and SHA-256s, sorted by path. */
  downloads: IPinnedDownload[];
}
