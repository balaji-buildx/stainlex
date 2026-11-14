import { crc32 } from 'node:zlib';

/** A field of a zip record: its byte offset, its width (2 or 4 bytes) and its value. */
type ZipField = readonly [offset: number, width: 2 | 4, value: number];

/**
 * Builds a fixed-size zip record from its non-zero fields.
 *
 * @param size - the record's size in bytes.
 * @param fields - the fields to write, little-endian.
 * @returns the record.
 */
function buildRecord(size: number, fields: readonly ZipField[]): Buffer {
  const record = Buffer.alloc(size);
  for (const [offset, width, value] of fields) {
    if (width === 2) {
      record.writeUInt16LE(value, offset);
    } else {
      record.writeUInt32LE(value, offset);
    }
  }
  return record;
}

/** One stored zip entry: its local record and its central-directory record. */
function buildEntry(
  name: string,
  text: string,
  offset: number,
): { local: Buffer; central: Buffer } {
  const data = Buffer.from(text);
  const nameBytes = Buffer.from(name);
  const checksum = crc32(data);
  const local = buildRecord(30, [
    [0, 4, 0x04034b50],
    [4, 2, 20],
    [14, 4, checksum],
    [18, 4, data.length],
    [22, 4, data.length],
    [26, 2, nameBytes.length],
  ]);
  const central = buildRecord(46, [
    [0, 4, 0x02014b50],
    [4, 2, 20],
    [6, 2, 20],
    [16, 4, checksum],
    [20, 4, data.length],
    [24, 4, data.length],
    [28, 2, nameBytes.length],
    [42, 4, offset],
  ]);
  return {
    local: Buffer.concat([local, nameBytes, data]),
    central: Buffer.concat([central, nameBytes]),
  };
}

/**
 * Builds a zip of stored (uncompressed) text entries, with no zip library.
 *
 * @param entries - file name to text, in the order written.
 * @returns the zip's bytes: enough for a wheel that `uv publish` and `pip download` read.
 */
export function buildStoredZip(entries: Readonly<Record<string, string>>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const entry = buildEntry(name, text, offset);
    locals.push(entry.local);
    centrals.push(entry.central);
    offset += entry.local.length;
  }
  const directory = Buffer.concat(centrals);
  const end = buildRecord(22, [
    [0, 4, 0x06054b50],
    [8, 2, locals.length],
    [10, 2, locals.length],
    [12, 4, directory.length],
    [16, 4, offset],
  ]);
  return Buffer.concat([...locals, directory, end]);
}
