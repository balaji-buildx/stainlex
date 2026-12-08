/**
 * One file written into a scratch directory.
 */
export interface IScratchFile {
  /** Its path below the scratch directory, with forward slashes. */
  readonly path: string;
  /** Its bytes. */
  readonly bytes: Buffer;
}
