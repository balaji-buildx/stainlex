/**
 * Keeps the HTML run reports (F48, M16 design §10, appendix §A.1): writes one whole, and keeps the newest few.
 *
 * @remarks
 * The CLI and the daemon bind `FileRunReportStore`; the serverless runners bind their object stores.
 */
export interface IRunReportStore {
  /**
   * Writes one report, whole or not at all.
   *
   * @param path - where the report goes.
   * @param chunks - the report's text, in order.
   * @returns once the report is in place; rejects with the cause when it cannot be written, leaving no partial one.
   */
  write(path: string, chunks: Iterable<string>): Promise<void>;

  /**
   * Deletes all but the newest reports under a directory; anything not named as a run report is left alone.
   *
   * @param directory - where the reports are kept.
   * @param kept - how many of the newest to keep.
   */
  prune(directory: string, kept: number): Promise<void>;
}
