import type { IRunReportStore } from '@stainlex/monitor';

import { isGcsPath } from './gcs-path.function.js';

/**
 * Sends each report path to the store that keeps it (F48, M16 task 1040): a `gs://` path to Cloud Storage, any other
 * path to disk.
 *
 * @remarks
 * Core builds its parts once, and the report path arrives later in the request, so the choice has to be made per call.
 */
export class RoutingRunReportStore implements IRunReportStore {
  /**
   * @param cloudStore - keeps a `gs://` path.
   * @param fileStore - keeps every other path.
   */
  constructor(
    private readonly cloudStore: IRunReportStore,
    private readonly fileStore: IRunReportStore,
  ) {}

  /**
   * Writes one report to the store the path belongs to.
   *
   * @param path - where the report goes.
   * @param chunks - the report's text, in order.
   * @returns once that store has written it; rejects as it does.
   */
  write(path: string, chunks: Iterable<string>): Promise<void> {
    return this.storeFor(path).write(path, chunks);
  }

  /**
   * Prunes the reports of the store the directory belongs to.
   *
   * @param directory - where the reports are kept.
   * @param kept - how many of the newest to keep.
   */
  prune(directory: string, kept: number): Promise<void> {
    return this.storeFor(directory).prune(directory, kept);
  }

  private storeFor(path: string): IRunReportStore {
    return isGcsPath(path) ? this.cloudStore : this.fileStore;
  }
}
