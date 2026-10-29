import { createHash } from 'node:crypto';

/**
 * Hashes the spec file for the `openapi_spec_hash` that F34 writes to `.stats.yml`.
 *
 * @remarks
 * MD5 because the values Stainless writes are 32 hex characters. It is a change detector, not a
 * security boundary, so its weakness does not matter. Stainless's exact algorithm is UNCONFIRMED
 * and parity is measured on the public surface, so stainlex need not reproduce its values (F1, D24).
 */
export class InputHashService {
  /**
   * Hashes a spec file's bytes.
   *
   * @param rawBytes - the file exactly as read from disk, BOM and line endings included.
   * @returns 32 lowercase hex characters.
   * @remarks
   * The hash is over the raw bytes and not over the parsed document, so reformatting the file
   * changes it and a BOM counts. That is the "before any transforms" rule of F1 and decision D24.
   */
  md5Hex(rawBytes: Uint8Array): string {
    return createHash('md5').update(rawBytes).digest('hex');
  }
}
