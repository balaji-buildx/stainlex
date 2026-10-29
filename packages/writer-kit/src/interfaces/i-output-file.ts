/**
 * One file a target writer produces, held in memory until the output file writer commits it.
 *
 * @remarks
 * `path` is POSIX and relative to the output root, so the SDK model, the writers and the formatters
 * never see an operating-system path (P3). Only `OutputFileWriterService` converts it for the OS, and
 * it rejects an absolute path or one that climbs out of the root.
 */
export interface IOutputFile {
  /** POSIX path relative to the output root, e.g. `src/resources/users.ts`. */
  path: string;
  /** The file's text. The writer normalises its line endings; the producer need not. */
  content: string;
}
