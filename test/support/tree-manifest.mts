import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import type { ITreeManifest } from './interfaces/i-determinism-manifest.ts';

/**
 * Lists every file below a directory as a POSIX path relative to it.
 *
 * @param root - the directory.
 * @returns the paths, sorted by code unit.
 */
export function listFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

/**
 * Hashes a tree twice over in one read: SHA-256 per file, and SHA-256 over the sorted
 * `(path, bytes)` pairs for the whole.
 *
 * @remarks
 * The writer's determinism claim (P3) is about bytes, so the manifest hashes bytes and nothing the
 * file system adds: no mode, no timestamp. The per-file digests exist so a cross-machine compare
 * can name the file that diverged rather than only say the trees differ.
 *
 * @param root - the directory.
 * @returns the tree hash and the per-file digests, keyed by POSIX path in sorted order.
 */
export function buildTreeManifest(root: string): ITreeManifest {
  const tree = createHash('sha256');
  const files: Record<string, string> = {};
  for (const path of listFiles(root)) {
    const bytes = readFileSync(join(root, path));
    tree.update(`${path}\0`);
    tree.update(bytes);
    tree.update('\0');
    files[path] = createHash('sha256').update(bytes).digest('hex');
  }
  return { treeHash: tree.digest('hex'), files };
}

/**
 * Hashes a tree: SHA-256 over its sorted `(path, bytes)` pairs.
 *
 * @param root - the directory.
 * @returns the hex digest.
 */
export function hashTree(root: string): string {
  return buildTreeManifest(root).treeHash;
}
