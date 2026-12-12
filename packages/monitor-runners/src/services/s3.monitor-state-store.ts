import {
  emptyMonitorState,
  parseMonitorStateText,
  toMonitorStateText,
  type IMonitorState,
  type IMonitorStateRead,
  type IMonitorStateStore,
  type IMonitorStateWriteOutcome,
  type ISchemaValidatorSource,
} from '@stainlex/monitor';

import type { IS3ObjectClient } from '../interfaces/i-s3-object-client.js';
import { parseS3Location } from './s3-location.function.js';

/** What a failure reads as, with the cause's name and message and never an object's content. */
const describeFailure = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : 'the request failed';

/**
 * Keeps the monitor's state in one S3 object (F48, M16 design S-3): the Lambda runner's `IMonitorStateStore`, its
 * path `s3://<bucket>/<key>`.
 *
 * @remarks
 * The bytes are the file store's (`toMonitorStateText`). S3 has no revision here, so `read` gives `null` and `write`
 * ignores the one passed; the Lambda runs under a reserved concurrency of one. Failures answer, never reject: a
 * failed write is `isWritten: false`, which the run raises as `Monitor/StateUnwritable`.
 */
export class S3MonitorStateStore implements IMonitorStateStore {
  /**
   * @param client - the bucket's client.
   * @param validators - gives the state's validator.
   */
  constructor(
    private readonly client: IS3ObjectClient,
    private readonly validators: ISchemaValidatorSource,
  ) {}

  /**
   * Reads the state.
   *
   * @param path - `s3://<bucket>/<key>`.
   * @returns the state; empty with no problem when the object is missing (lost state is never an error), and empty
   *   with the problem when it cannot be fetched, parsed or validated. The problem names the cause, never the content.
   */
  async read(path: string): Promise<IMonitorStateRead> {
    let text: string | null;
    try {
      const { bucket, key } = parseS3Location(path);
      text = await this.client.getObject(bucket, key);
    } catch (error) {
      return {
        state: emptyMonitorState(),
        problem: describeFailure(error),
        revision: null,
        isAccessFailure: true,
      };
    }
    if (text === null) {
      return { state: emptyMonitorState(), problem: null, revision: null };
    }
    return parseMonitorStateText(text, this.validators.state());
  }

  /**
   * Writes the state, replacing the object whole.
   *
   * @param path - `s3://<bucket>/<key>`.
   * @param state - the state to keep.
   * @param _revision - ignored: the object has no revision here.
   * @returns written, or not written with the cause as the problem; never rejects.
   */
  async write(
    path: string,
    state: IMonitorState,
    _revision: string | null,
  ): Promise<IMonitorStateWriteOutcome> {
    try {
      const { bucket, key } = parseS3Location(path);
      await this.client.putObject(bucket, key, toMonitorStateText(state), 'application/json');
      return { isWritten: true, problem: null, isConflict: false };
    } catch (error) {
      return { isWritten: false, problem: describeFailure(error), isConflict: false };
    }
  }
}
