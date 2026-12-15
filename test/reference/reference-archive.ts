// A pinned source as one tarball: `pnpm reference:pack` writes each source's pinned files into a deterministic
// `<cacheDirectory>.tar.gz`, re-hosted as an asset of the `fixture-reference-sources` release, and the fetcher reads
// one back, so a cold cache downloads a source in one request instead of one per file.
//
// Plain ustar (POSIX.1-1988), written and read here because Node has no tar: regular files only, paths sorted,
// mode 0644, uid, gid and mtime 0, no user or group names, and the gzip header's OS byte fixed, so the same pins
// give the same bytes on every machine. Nothing read from a tarball is trusted: the fetcher keeps an entry only
// when its path is pinned and its SHA-256 is the pin.
//
// Run under plain Node by the fetch and pack scripts, with its built-in type stripping, so it uses only erasable
// TypeScript and imports nothing but Node built-ins, the pin helpers and types.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import type { IPinnedSource } from '../parity/interfaces/i-pinned-source.js';
import { toSha256 } from '../parity/pinned-source.ts';
import { ReferenceArchiveException } from './exceptions/reference-archive.exception.ts';
import { ReferenceHashMismatchException } from './exceptions/reference-hash-mismatch.exception.ts';
import type { IArchiveEntry } from './interfaces/i-archive-entry.js';

/** A ustar header and every file's content are laid out in blocks of this many bytes. */
const blockSize = 512;

/** Where each header field starts, and how many bytes it has (ustar, POSIX.1-1988). */
const nameOffset = 0;
const nameLength = 100;
const modeOffset = 100;
const uidOffset = 108;
const gidOffset = 116;
const idLength = 8;
const sizeOffset = 124;
const mtimeOffset = 136;
const numberLength = 12;
const checksumOffset = 148;
const checksumLength = 8;
const typeOffset = 156;
const magicOffset = 257;
const prefixOffset = 345;
const prefixLength = 155;

/** The magic `ustar\0` followed by the version `00`, which sit side by side. */
const ustarMagicAndVersion = 'ustar\u000000';

/** Every entry is a read-only regular file: `rw-r--r--`. */
const fileMode = 0o644;

/** The type flag of a regular file, `0`; an old tar writes a NUL instead. */
const regularFileType = 0x30;
const oldRegularFileType = 0x00;

/** `/`, the byte a long path is split at. */
const slashByte = 0x2f;

/** The gzip header's OS byte, which zlib sets from the platform; 255 is "unknown" on every platform. */
const gzipOsOffset = 9;
const unknownOs = 255;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Counts the zero bytes that fill a file's content up to the next block.
 *
 * @param size - the content's length.
 * @returns 0 to 511.
 */
function toPaddingLength(size: number): number {
  return (blockSize - (size % blockSize)) % blockSize;
}

/**
 * Writes a number as zero-padded octal, leaving the field's last byte NUL.
 *
 * @param header - the header block.
 * @param offset - where the field starts.
 * @param length - the field's length.
 * @param value - the number.
 */
function writeOctal(header: Uint8Array, offset: number, length: number, value: number): void {
  header.set(encoder.encode(value.toString(8).padStart(length - 1, '0')), offset);
}

/**
 * Splits a path into a ustar `prefix` and `name`: the whole path is the name when it fits in 100 bytes, else it is
 * split at the first `/` that leaves a name of at most 100 bytes and a prefix of at most 155.
 *
 * @param path - the repository path.
 * @returns the prefix (empty when none is needed) and the name, UTF-8 encoded.
 * @throws ReferenceArchiveException when no `/` splits the path so both parts fit.
 */
function splitArchivePath(path: string): [Uint8Array, Uint8Array] {
  const whole = encoder.encode(path);
  if (whole.byteLength <= nameLength) {
    return [new Uint8Array(), whole];
  }
  let slash = whole.indexOf(slashByte);
  while (slash !== -1 && slash <= prefixLength) {
    if (whole.byteLength - slash - 1 <= nameLength) {
      return [whole.subarray(0, slash), whole.subarray(slash + 1)];
    }
    slash = whole.indexOf(slashByte, slash + 1);
  }
  throw new ReferenceArchiveException(`${path} does not fit a ustar header.`);
}

/**
 * Writes the header block of one regular file.
 *
 * @param path - its repository path.
 * @param size - its length in bytes.
 * @returns the 512-byte header, its checksum filled in.
 * @throws ReferenceArchiveException when the path does not fit.
 */
function toHeader(path: string, size: number): Uint8Array {
  const header = new Uint8Array(blockSize);
  const [prefix, name] = splitArchivePath(path);
  header.set(name, nameOffset);
  writeOctal(header, modeOffset, idLength, fileMode);
  writeOctal(header, uidOffset, idLength, 0);
  writeOctal(header, gidOffset, idLength, 0);
  writeOctal(header, sizeOffset, numberLength, size);
  writeOctal(header, mtimeOffset, numberLength, 0);
  header[typeOffset] = regularFileType;
  header.set(encoder.encode(ustarMagicAndVersion), magicOffset);
  header.set(prefix, prefixOffset);
  // The checksum is the sum of every header byte, counting its own field as eight spaces.
  header.fill(0x20, checksumOffset, checksumOffset + checksumLength);
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  header.set(encoder.encode(`${checksum.toString(8).padStart(6, '0')}\u0000 `), checksumOffset);
  return header;
}

/**
 * Writes files as one deterministic gzipped ustar archive: sorted by path, each a regular file with fixed metadata,
 * closed by the two zero blocks that end an archive.
 *
 * @param entries - the files, in any order.
 * @returns the `.tar.gz` bytes; the same entries always give the same bytes.
 * @throws ReferenceArchiveException when a path does not fit a ustar header.
 */
export function writeArchive(entries: readonly IArchiveEntry[]): Uint8Array {
  const sorted = [...entries].sort((left, right) => (left.path < right.path ? -1 : 1));
  const blocks = sorted.flatMap((entry) => [
    toHeader(entry.path, entry.bytes.byteLength),
    entry.bytes,
    new Uint8Array(toPaddingLength(entry.bytes.byteLength)),
  ]);
  blocks.push(new Uint8Array(blockSize * 2));
  const archive = gzipSync(Buffer.concat(blocks), { level: 9 });
  archive[gzipOsOffset] = unknownOs;
  return archive;
}

/**
 * Reads a header field as text, up to its first NUL.
 *
 * @param tar - the archive.
 * @param offset - where the field starts.
 * @param length - the field's length.
 * @returns the text.
 */
function readText(tar: Uint8Array, offset: number, length: number): string {
  const field = tar.subarray(offset, offset + length);
  const end = field.indexOf(0);
  return decoder.decode(end === -1 ? field : field.subarray(0, end));
}

/**
 * Reads a header field as octal.
 *
 * @param tar - the archive.
 * @param offset - where the field starts.
 * @param length - the field's length.
 * @returns the number.
 * @throws ReferenceArchiveException when the field is not octal.
 */
function readOctal(tar: Uint8Array, offset: number, length: number): number {
  const value = Number.parseInt(readText(tar, offset, length).trim(), 8);
  if (!Number.isInteger(value)) {
    throw new ReferenceArchiveException(
      `The tarball has a malformed header at byte ${String(offset)}.`,
    );
  }
  return value;
}

/**
 * Reads an entry's path and refuses one that could land outside the source's cache directory.
 *
 * @param tar - the archive.
 * @param offset - where the entry's header starts.
 * @returns the path, `prefix/name` when the header has a prefix.
 * @throws ReferenceArchiveException for an absolute path, a drive letter, a backslash, or an empty, `.` or `..`
 *   segment.
 */
function readArchivePath(tar: Uint8Array, offset: number): string {
  const prefix = readText(tar, offset + prefixOffset, prefixLength);
  const name = readText(tar, offset + nameOffset, nameLength);
  const path = prefix === '' ? name : `${prefix}/${name}`;
  const hasUnsafeSegment = path
    .split('/')
    .some((segment) => segment === '' || segment === '.' || segment === '..');
  if (hasUnsafeSegment || path.includes('\\') || /^[A-Za-z]:/.test(path)) {
    throw new ReferenceArchiveException(`The tarball names the unsafe path ${path}.`);
  }
  return path;
}

/**
 * Says whether the block at an offset is a zero block, which ends the archive.
 *
 * @param tar - the archive.
 * @param offset - where the next header would start.
 * @returns `true` at the end of the archive.
 * @throws ReferenceArchiveException when the archive ends before its end blocks.
 */
function isEndOfArchive(tar: Uint8Array, offset: number): boolean {
  if (offset + blockSize > tar.byteLength) {
    throw new ReferenceArchiveException(`The tarball is truncated at byte ${String(offset)}.`);
  }
  return tar.subarray(offset, offset + blockSize).every((byte) => byte === 0);
}

/**
 * Reads every regular file of an uncompressed ustar archive; any other entry (a directory, a link, a pax header)
 * is skipped.
 *
 * @param tar - the archive, gzip already decoded.
 * @returns the files, in archive order.
 * @throws ReferenceArchiveException when the archive is truncated or malformed, or names an unsafe path.
 */
export function readArchiveEntries(tar: Uint8Array): IArchiveEntry[] {
  const entries: IArchiveEntry[] = [];
  let offset = 0;
  while (!isEndOfArchive(tar, offset)) {
    const size = readOctal(tar, offset + sizeOffset, numberLength);
    const contentStart = offset + blockSize;
    if (contentStart + size > tar.byteLength) {
      throw new ReferenceArchiveException(`The tarball is truncated at byte ${String(offset)}.`);
    }
    const typeFlag = tar[offset + typeOffset];
    if (typeFlag === regularFileType || typeFlag === oldRegularFileType) {
      entries.push({
        path: readArchivePath(tar, offset),
        bytes: new Uint8Array(tar.subarray(contentStart, contentStart + size)),
      });
    }
    offset = contentStart + size + toPaddingLength(size);
  }
  return entries;
}

/**
 * Packs every pinned file of a source, read from its cache, into one deterministic tarball.
 *
 * @param source - the pinned source.
 * @param cacheRoot - the absolute cache directory its `cacheDirectory` is below.
 * @returns the `.tar.gz` bytes, holding exactly the pinned files.
 * @throws ReferenceArchiveException when a pinned file is not cached.
 * @throws ReferenceHashMismatchException when a cached file's SHA-256 is not its pin.
 */
export function packPinnedSource(source: IPinnedSource, cacheRoot: string): Uint8Array {
  const entries = source.files.map((file): IArchiveEntry => {
    const cachePath = join(cacheRoot, source.cacheDirectory, file.path);
    if (!existsSync(cachePath)) {
      throw new ReferenceArchiveException(
        `${source.cacheDirectory}/${file.path} is not cached: fetch the source first.`,
      );
    }
    const bytes = readFileSync(cachePath);
    const sha256 = toSha256(bytes);
    if (sha256 !== file.sha256) {
      throw new ReferenceHashMismatchException(cachePath, file.sha256, sha256);
    }
    return { path: file.path, bytes };
  });
  return writeArchive(entries);
}
