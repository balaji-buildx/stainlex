import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  pinnedConverterLockFileName,
  postmanConverterMarkerName,
} from '../constants/postman-converter-setup.constant.js';

/**
 * Computes the setup key: the SHA-256 of the pinned lock's bytes, which `stainlex postman setup` writes into the
 * marker and every loader compares against it.
 *
 * @param pinnedDirectory - the directory holding the pinned `package-lock.json`.
 * @returns the key, as lowercase hex.
 */
export async function readPinnedSetupKey(pinnedDirectory: string): Promise<string> {
  const lock = await readFile(join(pinnedDirectory, pinnedConverterLockFileName));
  return createHash('sha256').update(lock).digest('hex');
}

/**
 * Reads the marker setup wrote last into a converter directory.
 *
 * @param converterDirectory - the converter directory.
 * @returns the marker's content, or `null` when it is missing or unreadable.
 */
export function readSetupMarker(converterDirectory: string): Promise<string | null> {
  return readFile(join(converterDirectory, postmanConverterMarkerName), 'utf8').catch(() => null);
}
