import type { IOutputFile } from '../interfaces/i-output-file.js';

/**
 * Formats one language's source in-process, so no formatter binary is needed on the machine.
 */
export interface IFormatter {
  /**
   * Formats one file.
   *
   * @param file - the file to format.
   * @returns the same path with formatted content. The input is not modified.
   */
  format(file: IOutputFile): Promise<IOutputFile>;
}
