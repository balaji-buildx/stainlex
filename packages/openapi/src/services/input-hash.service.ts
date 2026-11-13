import { createHash } from 'node:crypto';

import type { ISpecSourceFile } from '../interfaces/i-spec-source-file.js';

/**
 * Hashes the spec's files for the `openapi_spec_hash` that F34 writes to `.stats.yml`, and the
 * config file for its `config_hash`.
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

  /**
   * Hashes a spec file's bytes with SHA-256, the hash a Stainless `openapi_spec_url` file name
   * carries (reference SDKs v1 §3).
   *
   * @param rawBytes - the file exactly as read from disk.
   * @returns 64 lowercase hex characters.
   * @remarks
   * Stainless hashed its transformed spec, which stainlex cannot reproduce byte for byte, so
   * adoption compares this hash of the raw spec for information only (F46, M7 design §3.3 rung 2).
   */
  sha256Hex(rawBytes: Uint8Array): string {
    return createHash('sha256').update(rawBytes).digest('hex');
  }

  /**
   * Hashes every file a spec was read from.
   *
   * @param files - the spec's source files, in load order.
   * @returns 32 lowercase hex characters.
   * @remarks
   * One file hashes as {@link md5Hex} of its bytes, so a single-file spec keeps the value M0 wrote.
   * Several files, local or remote, hash as one MD5 over, per file in load order, its decimal byte
   * length, a newline, then its bytes: the length keeps two files from hashing like their concatenation.
   */
  hashSpecSources(files: readonly ISpecSourceFile[]): string {
    const [onlyFile] = files;
    if (files.length === 1 && onlyFile !== undefined) {
      return this.md5Hex(onlyFile.rawBytes);
    }
    const hash = createHash('md5');
    for (const file of files) {
      hash.update(`${file.rawBytes.byteLength}\n`).update(file.rawBytes);
    }
    return hash.digest('hex');
  }
}
