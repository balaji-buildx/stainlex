import type {
  IMonitorState,
  IMonitorStateRead,
  IMonitorStateStore,
  IMonitorStateWriteOutcome,
} from '@stainlex/monitor';

import { isGcsPath } from './gcs-path.function.js';

/**
 * Sends each state path to the store that keeps it (F48, M16 task 1040): a `gs://` path to Cloud Storage, any other
 * path to disk.
 *
 * @remarks
 * Core builds its parts once, and the state path arrives later in the request, so the choice has to be made per call.
 */
export class RoutingMonitorStateStore implements IMonitorStateStore {
  /**
   * @param cloudStore - keeps a `gs://` path.
   * @param fileStore - keeps every other path.
   */
  constructor(
    private readonly cloudStore: IMonitorStateStore,
    private readonly fileStore: IMonitorStateStore,
  ) {}

  /**
   * Reads the state from the store the path belongs to.
   *
   * @param path - where the state is kept.
   * @returns that store's read.
   */
  read(path: string): Promise<IMonitorStateRead> {
    return this.storeFor(path).read(path);
  }

  /**
   * Writes the state to the store the path belongs to.
   *
   * @param path - where the state is kept.
   * @param state - the state to keep.
   * @param revision - the revision the run read, or `null`.
   * @returns that store's outcome.
   */
  write(
    path: string,
    state: IMonitorState,
    revision: string | null,
  ): Promise<IMonitorStateWriteOutcome> {
    return this.storeFor(path).write(path, state, revision);
  }

  private storeFor(path: string): IMonitorStateStore {
    return isGcsPath(path) ? this.cloudStore : this.fileStore;
  }
}
