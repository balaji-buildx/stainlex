// The pure half of `pnpm parity:fetch`'s pinned sources: which listed files a pin keeps, how a
// download is checked against the listing, and the only two URLs a source is ever read from.
//
// Run under plain Node by fetch-spec.ts, with its built-in type stripping, so it uses only erasable
// TypeScript and imports nothing but Node built-ins and types.

import { createHash } from 'node:crypto';

import type { IGitTree } from './interfaces/i-git-tree.js';
import type { IGitTreeEntry } from './interfaces/i-git-tree-entry.js';
import type { IPinnedSource } from './interfaces/i-pinned-source.js';

/** GitHub's REST API host: used for one tree listing per source, and only while it is unpinned. */
const listingHost = 'https://api.github.com';

/** The only host file content is read from. */
const contentHost = 'https://raw.githubusercontent.com';

/**
 * Lists the files a pin keeps: the blobs whose path one of the include rules matches.
 *
 * @param tree - the commit's recursive tree listing.
 * @param include - regular expressions over repository paths.
 * @returns the matching blobs, sorted by path, so the pins are written in a stable order.
 */
export function selectPinnedEntries(tree: IGitTree, include: readonly string[]): IGitTreeEntry[] {
  const rules = include.map((rule) => new RegExp(rule));
  return tree.tree
    .filter((entry) => entry.type === 'blob' && rules.some((rule) => rule.test(entry.path)))
    .sort((left, right) => (left.path < right.path ? -1 : 1));
}

/**
 * Hashes bytes as git hashes a blob: the SHA-1 of `blob <size>\0` followed by the bytes.
 *
 * @remarks
 * A tree listing names each file by this hash, so a download that matches it is exactly the file
 * that commit holds, before its SHA-256 is pinned.
 *
 * @param bytes - the file's bytes.
 * @returns the git object SHA-1, as lower-case hex.
 */
export function toGitBlobSha1(bytes: Uint8Array): string {
  return createHash('sha1')
    .update(`blob ${String(bytes.byteLength)}\0`)
    .update(bytes)
    .digest('hex');
}

/**
 * Hashes bytes with SHA-256, the hash every pin records.
 *
 * @param bytes - the file's bytes.
 * @returns the SHA-256, as lower-case hex.
 */
export function toSha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * The URL of a source's recursive tree listing at its commit.
 *
 * @param source - the source.
 * @returns the GitHub REST URL.
 */
export function treeUrl(source: IPinnedSource): string {
  return `${listingHost}/repos/${source.repository}/git/trees/${source.commit}?recursive=1`;
}

/**
 * The URL of one file's content at the source's commit, never at a branch or tag that could move.
 *
 * @param source - the source.
 * @param path - the file's repository path.
 * @returns the raw-content URL, each path segment percent-encoded.
 */
export function rawFileUrl(source: IPinnedSource, path: string): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return `${contentHost}/${source.repository}/${source.commit}/${encodedPath}`;
}

/**
 * Says whether parsed JSON is a tree listing.
 *
 * @param value - the parsed response.
 * @returns `true` when it has a `tree` array and a `truncated` flag.
 */
export function isGitTree(value: unknown): value is IGitTree {
  return (
    typeof value === 'object' &&
    value !== null &&
    'tree' in value &&
    Array.isArray(value.tree) &&
    'truncated' in value &&
    typeof value.truncated === 'boolean'
  );
}
