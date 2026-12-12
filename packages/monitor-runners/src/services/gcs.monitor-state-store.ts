import {
  emptyState,
  MonitorStateCodec,
  type IMonitorState,
  type IMonitorStateRead,
  type IMonitorStateStore,
  type IMonitorStateWriteOutcome,
  type ISchemaValidatorSource,
} from '@stainlex/monitor';

import type { IGcsObjectClient } from '../interfaces/i-gcs-object-client.js';
import { parseGcsPath } from './gcs-path.function.js';

/** The generation `ifGenerationMatch` takes to write only when no live object of the name exists (G17). */
const absentGeneration = '0';

/**
 * Keeps the monitor's state in one Cloud Storage object (F48, M16 task 1040), for the Cloud Run runner.
 *
 * @remarks
 * The `revision` is the object's generation. A write sends it as `ifGenerationMatch` (`0` when the read found no
 * object), so a run that lost a race to a newer state writes nothing and the store answers `isConflict`; the newer
 * state stays. The bytes equal the file store's, from the same `MonitorStateCodec`. A failed write is `isWritten:
 * false` with the problem, never a rejection, so the run raises `Monitor/StateUnwritable` and keeps its report.
 */
export class GcsMonitorStateStore implements IMonitorStateStore {
  private readonly codec: MonitorStateCodec;

  /**
   * @param client - makes the Cloud Storage calls.
   * @param validators - gives the state's validator.
   */
  constructor(
    private readonly client: IGcsObjectClient,
    validators: ISchemaValidatorSource,
  ) {
    this.codec = new MonitorStateCodec(validators);
  }

  /**
   * Reads the state.
   *
   * @param path - the `gs://<bucket>/<object>` path of the state.
   * @returns the state with the object's generation as revision; empty with no problem when the object is missing,
   *   and empty with the problem when it cannot be read or parsed.
   */
  async read(path: string): Promise<IMonitorStateRead> {
    const location = parseGcsPath(path);
    if (location === null || location.name === '') {
      return {
        state: emptyState(),
        problem: 'it is not a gs:// path of an object',
        revision: null,
      };
    }
    const object = await this.client.read(location.bucket, location.name);
    if (object.problem !== null) {
      return { state: emptyState(), problem: object.problem, revision: null };
    }
    return object.text === null
      ? { state: emptyState(), problem: null, revision: null }
      : this.codec.decode(object.text, object.generation);
  }

  /**
   * Writes the state, replacing the object whole, only while it still has the generation the run read.
   *
   * @param path - the `gs://<bucket>/<object>` path of the state.
   * @param state - the state to keep.
   * @param revision - the generation the run read, or `null` when it found no object.
   * @returns written; `isConflict` when a newer state is in place, which is left alone; otherwise the problem.
   */
  async write(
    path: string,
    state: IMonitorState,
    revision: string | null,
  ): Promise<IMonitorStateWriteOutcome> {
    const location = parseGcsPath(path);
    if (location === null || location.name === '') {
      return {
        isWritten: false,
        problem: 'it is not a gs:// path of an object',
        isConflict: false,
      };
    }
    const result = await this.client.write({
      bucket: location.bucket,
      name: location.name,
      body: this.codec.encode(state),
      contentType: 'application/json',
      ifGenerationMatch: revision ?? absentGeneration,
    });
    return {
      isWritten: result.isWritten,
      problem: result.problem,
      isConflict: result.isPreconditionFailed,
    };
  }
}
