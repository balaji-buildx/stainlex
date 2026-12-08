// The network-free half of `pnpm parity:fetch`'s pinned sources: which listed files a pin keeps, how a
// download is checked against the listing, the all-or-nothing pin over an injected download, and the
// only two URLs a source is ever read from.
//
// Run under plain Node by fetch-spec.ts, with its built-in type stripping, so it uses only erasable
// TypeScript and imports nothing but Node built-ins and types.

import { createHash } from 'node:crypto';

import type { IGitTree } from './interfaces/i-git-tree.js';
import type { IGitTreeEntry } from './interfaces/i-git-tree-entry.js';
import type { IPinnedDownload } from './interfaces/i-pinned-download.js';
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

/** The bytes of an empty file, which `raw.githubusercontent.com` refuses to serve (it answers 501). */
export const emptyBytes = new Uint8Array();

/**
 * Says whether a git object SHA-1 is the empty blob's, so the file is known to have no bytes and is
 * never downloaded.
 *
 * @param blobSha - a blob's SHA-1 from a tree listing.
 * @returns `true` for the SHA-1 of the empty blob.
 */
export function isEmptyBlob(blobSha: string): boolean {
  return blobSha === toGitBlobSha1(emptyBytes);
}

/**
 * Reads one kept file: downloaded, except an empty blob, which has no bytes and is never requested.
 *
 * @param source - the source the entry belongs to.
 * @param entry - the tree entry to read.
 * @param download - reads one URL's bytes.
 * @returns the file's bytes.
 */
async function readPinnedEntry(
  source: IPinnedSource,
  entry: IGitTreeEntry,
  download: (url: string) => Promise<Uint8Array>,
): Promise<Uint8Array> {
  return isEmptyBlob(entry.sha) ? emptyBytes : download(rawFileUrl(source, entry.path));
}

/**
 * Downloads every file a pin keeps and checks each against the listing's git blob hash, all or
 * nothing.
 *
 * @remarks
 * A pin is the moment trust is established, so it is never partial. A truncated listing refuses
 * before any download. A file that fails to download or to match is collected, and when any did, the
 * whole pin is refused naming each one, so the reference file is never written with a file missing.
 *
 * @param source - the unpinned source.
 * @param listing - the commit's recursive tree listing.
 * @param download - reads one URL's bytes (`fetch` in the script, a stub in tests).
 * @returns every kept file with its bytes and SHA-256, sorted by path.
 * @throws Error naming the source when the listing is truncated or any file failed.
 */
export async function downloadPinnedEntries(
  source: IPinnedSource,
  listing: IGitTree,
  download: (url: string) => Promise<Uint8Array>,
): Promise<IPinnedDownload[]> {
  if (listing.truncated) {
    throw new Error(`No pins written for ${source.repository}: its tree listing is truncated.`);
  }
  const downloads: IPinnedDownload[] = [];
  const failures: string[] = [];
  for (const entry of selectPinnedEntries(listing, source.include)) {
    try {
      const bytes = await readPinnedEntry(source, entry, download);
      if (toGitBlobSha1(bytes) !== entry.sha) {
        throw new Error(`its git blob hash is not the listed ${entry.sha}`);
      }
      downloads.push({ path: entry.path, sha256: toSha256(bytes), bytes });
    } catch (error) {
      failures.push(`${entry.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`No pins written for ${source.repository}:\n${failures.join('\n')}`);
  }
  return downloads;
}
