import { crc32, inflateRawSync } from 'node:zlib';

import { DenoArchiveInvalidException } from '../exceptions/deno-archive-invalid.exception.js';
import type { IDenoZipEntry } from '../interfaces/i-deno-zip-entry.js';

/** The most an executable may declare, which bounds the inflate. */
const maxExecutableBytes = 512 * 1024 * 1024;

/** The signature of a central directory entry. */
const centralDirectoryEntry = 0x02014b50;

/** The signature of a local file header. */
const localFileHeader = 0x04034b50;

/** The signature of the end of central directory record, as bytes. */
const endOfCentralDirectory = Buffer.from([0x50, 0x4b, 0x05, 0x06]);

/** The only entry names a Deno release zip may hold. */
const executableNames: readonly string[] = ['deno', 'deno.exe'];

/** The value a Zip64 archive puts in a 32-bit size or offset field. */
const zip64Marker = 0xffffffff;

/**
 * Reads the one `deno` or `deno.exe` entry out of a Deno release zip, which holds nothing else (R2). Nothing is
 * written: the entry's declared size bounds the inflate, and the bytes must match the declared size and CRC-32.
 *
 * @param archive - the zip, already checked against its pinned SHA-256 by the caller.
 * @returns the executable's bytes.
 * @throws DenoArchiveInvalidException when the zip is malformed (see {@link readSingleEntry}), uses a method other
 *   than stored or deflate, declares more than 512 MB, or its content differs from its declared size or CRC-32.
 * @remarks
 * `stainlex monitor setup` and `tools/seed-deno.mjs` both read the zip through this one function.
 */
export function extractDenoExecutable(archive: Uint8Array): Uint8Array {
  const bytes = Buffer.from(archive.buffer, archive.byteOffset, archive.byteLength);
  const entry = readSingleEntry(bytes);
  const data = sliceEntryData(bytes, entry);
  if (![0, 8].includes(entry.method)) {
    throw new DenoArchiveInvalidException(
      `it uses zip method ${String(entry.method)}, which stainlex cannot read.`,
    );
  }
  if (entry.size > maxExecutableBytes) {
    throw new DenoArchiveInvalidException(
      `its entry declares ${String(entry.size)} bytes, over 512 MB.`,
    );
  }
  const content =
    entry.method === 0 ? data : inflateRawSync(data, { maxOutputLength: Math.max(entry.size, 1) });
  if (content.length !== entry.size || crc32(content) !== entry.crc) {
    throw new DenoArchiveInvalidException('its entry does not match its declared size and CRC-32.');
  }
  return content;
}

/**
 * Reads and checks the central directory of a release zip, which must hold exactly one entry.
 *
 * @param archive - the zip.
 * @returns the entry.
 * @throws DenoArchiveInvalidException when the zip has no end record, not exactly one entry, or an entry
 *   {@link requireReadableEntry} refuses.
 */
function readSingleEntry(archive: Buffer): IDenoZipEntry {
  const endOffset = archive.lastIndexOf(endOfCentralDirectory);
  if (endOffset < 0 || archive.length < endOffset + 22) {
    throw new DenoArchiveInvalidException('it is not a zip file.');
  }
  const entryOffset = archive.readUInt32LE(endOffset + 16);
  if (archive.readUInt16LE(endOffset + 10) !== 1 || entryOffset + 46 > archive.length) {
    throw new DenoArchiveInvalidException('it must hold exactly one entry.');
  }
  if (archive.readUInt32LE(entryOffset) !== centralDirectoryEntry) {
    throw new DenoArchiveInvalidException('it has no central directory.');
  }
  const nameLength = archive.readUInt16LE(entryOffset + 28);
  const entry: IDenoZipEntry = {
    name: archive.toString('latin1', entryOffset + 46, entryOffset + 46 + nameLength),
    isEncrypted: (archive.readUInt16LE(entryOffset + 8) & 1) === 1,
    method: archive.readUInt16LE(entryOffset + 10),
    crc: archive.readUInt32LE(entryOffset + 16),
    compressedSize: archive.readUInt32LE(entryOffset + 20),
    size: archive.readUInt32LE(entryOffset + 24),
    localOffset: archive.readUInt32LE(entryOffset + 42),
  };
  requireReadableEntry(entry);
  return entry;
}

/**
 * Refuses an entry stainlex will not read.
 *
 * @param entry - the zip's one entry.
 * @throws DenoArchiveInvalidException when it is not named `deno` or `deno.exe`, is encrypted, or has a Zip64 size
 *   or offset.
 */
function requireReadableEntry(entry: IDenoZipEntry): void {
  if (!executableNames.includes(entry.name)) {
    throw new DenoArchiveInvalidException(
      `its entry is named ${entry.name}, not deno or deno.exe.`,
    );
  }
  if (
    entry.isEncrypted ||
    [entry.compressedSize, entry.size, entry.localOffset].includes(zip64Marker)
  ) {
    throw new DenoArchiveInvalidException(
      'its entry is encrypted or Zip64, which stainlex cannot read.',
    );
  }
}

/**
 * Cuts an entry's compressed bytes out of the archive.
 *
 * @param archive - the zip.
 * @param entry - the entry.
 * @returns its compressed bytes.
 * @throws DenoArchiveInvalidException when the local header is damaged or the data runs past the end of the archive.
 */
function sliceEntryData(archive: Buffer, entry: IDenoZipEntry): Buffer {
  const { localOffset } = entry;
  if (localOffset + 30 > archive.length || archive.readUInt32LE(localOffset) !== localFileHeader) {
    throw new DenoArchiveInvalidException('it has a damaged entry.');
  }
  const dataOffset =
    localOffset +
    30 +
    archive.readUInt16LE(localOffset + 26) +
    archive.readUInt16LE(localOffset + 28);
  if (dataOffset + entry.compressedSize > archive.length) {
    throw new DenoArchiveInvalidException('its entry is larger than the archive.');
  }
  return archive.subarray(dataOffset, dataOffset + entry.compressedSize);
}
