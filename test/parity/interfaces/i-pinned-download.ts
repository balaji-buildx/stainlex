import type { IPinnedFile } from './i-pinned-file.js';

/**
 * One file downloaded while a source is pinned, checked against the listing and not stored yet.
 */
export interface IPinnedDownload extends IPinnedFile {
  /** Its bytes, whose git blob hash matched the listing. */
  bytes: Uint8Array;
}
