import type { IFileArgument } from './i-file-argument.js';

/**
 * An `args` value that is a file argument: an object whose only key is `$file` (M2b task 64).
 */
export interface IFileArgumentValue {
  /** The file argument. */
  $file: IFileArgument;
}
