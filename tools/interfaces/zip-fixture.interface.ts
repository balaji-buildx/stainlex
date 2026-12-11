/** One entry of a zip a spec builds in memory. */
export interface IZipFixtureEntry {
  /** The entry's file name. */
  readonly name: string;
  /** Its uncompressed bytes. */
  readonly data: Buffer;
  /** Whether it is deflated rather than stored. */
  readonly deflate: boolean;
}

/** A crafted change to the first central-directory entry of a zip a spec builds. */
export interface IZipFixturePatch {
  /** The field's offset within the central directory. */
  readonly offset: number;
  /** The field's width, 2 or 4. */
  readonly bytes: 2 | 4;
  /** The value written there. */
  readonly value: number;
}
