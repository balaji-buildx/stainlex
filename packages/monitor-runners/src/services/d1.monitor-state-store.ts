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
import type { IClock } from '@stainlex/writer-kit';

import { d1Statements } from '../constants/d1-statements.constant.js';
import type { ID1Database } from '../interfaces/i-d1-database.js';

/**
 * Keeps the monitor's state in one D1 row (F48, M16 appendix §C.1 and §C.2): the JSON text the file store writes,
 * validated on read by the pre-compiled `state` validator.
 *
 * @remarks
 * The row is the only state, so the path is ignored and there is no revision: `read` gives `null` and `write` never
 * reports a conflict (the run lease keeps two runs apart). A failed write answers `isWritten: false`, which the run
 * raises as `Monitor/StateUnwritable`.
 */
export class D1MonitorStateStore implements IMonitorStateStore {
  /**
   * @param database - the Worker's D1 binding.
   * @param validators - gives the state's validator.
   * @param clock - stamps `updatedAt`.
   */
  constructor(
    private readonly database: ID1Database,
    private readonly validators: ISchemaValidatorSource,
    private readonly clock: IClock,
  ) {}

  /**
   * Reads the state.
   *
   * @param _path - ignored: there is one state row.
   * @returns the state; empty with no problem when the row is missing, empty with the problem when the row does not
   *   parse or validate (the run overwrites it), and empty with the problem and `isAccessFailure` when D1 cannot be
   *   read (the run keeps the stored state). The problem names the cause, never the content.
   */
  async read(_path: string): Promise<IMonitorStateRead> {
    let text: string | null;
    try {
      text = await this.database.prepare(d1Statements.readState).first<string>('document');
    } catch (error) {
      return {
        state: emptyMonitorState(),
        problem: this.describe(error, 'it cannot be read'),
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
   * Replaces the state row.
   *
   * @param _path - ignored: there is one state row.
   * @param state - the state to keep.
   * @param _revision - ignored: D1 has no revision.
   * @returns written, or not written with the cause; never a conflict.
   */
  async write(
    _path: string,
    state: IMonitorState,
    _revision: string | null,
  ): Promise<IMonitorStateWriteOutcome> {
    const document = toMonitorStateText(state);
    try {
      await this.database
        .prepare(d1Statements.writeState)
        .bind(document, this.clock.now().getTime())
        .run();
    } catch (error) {
      return {
        isWritten: false,
        problem: this.describe(error, 'it cannot be written'),
        isConflict: false,
      };
    }
    return { isWritten: true, problem: null, isConflict: false };
  }

  private describe(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
}
