/** The one entry of a Deno release zip, as its central directory declares it (R2). */
export interface IDenoZipEntry {
  /** The entry's file name: `deno` or `deno.exe`. */
  readonly name: string;
  /** Whether the entry is encrypted (general-purpose flag bit 0). */
  readonly isEncrypted: boolean;
  /** The compression method: `0` stored or `8` deflate. */
  readonly method: number;
  /** The CRC-32 of the uncompressed bytes. */
  readonly crc: number;
  /** The compressed size, in bytes. */
  readonly compressedSize: number;
  /** The uncompressed size, in bytes. */
  readonly size: number;
  /** Where the entry's local header starts in the archive. */
  readonly localOffset: number;
}
