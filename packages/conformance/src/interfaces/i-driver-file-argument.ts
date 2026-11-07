import type { FileSource } from '../enums/file-source.enum.js';

/**
 * A file argument as the scenario runner passes it to the driver, once the file is written (M2b task
 * 64, MB-17) (unconfirmed name).
 *
 * @remarks
 * The driver template keeps a mirror of this shape, which its `mirrored-types.spec.ts` checks this one
 * is assignable to, key for key.
 */
export interface IDriverFileArgument {
  /** The written file, `<fixture>/runs/<key>/files/<name>`, as an absolute operating-system path. */
  path: string;
  /** The file name the SDK sends. */
  name: string;
  /** The content type passed to `toFile`; absent when the scenario gives none. */
  type?: string;
  /** How the driver hands the file to the SDK. */
  source: FileSource;
}

/**
 * An `args` value the driver reads as a file argument: an object whose only key is `$file`
 * (unconfirmed name).
 */
export interface IDriverFileArgumentValue {
  /** The file argument. */
  $file: IDriverFileArgument;
}
