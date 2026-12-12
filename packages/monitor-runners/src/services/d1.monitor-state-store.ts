import type {
  IMonitorState,
  IMonitorStateRead,
  IMonitorStateStore,
  IMonitorStateWriteOutcome,
  ISchemaValidatorSource,
} from '@stainlex/monitor';
import type { IClock } from '@stainlex/writer-kit';

import { d1Statements } from '../constants/d1-statements.constant.js';
import type { ID1Database } from '../interfaces/i-d1-database.js';

/** The empty state: what a missing or unreadable row reads as. */
const emptyState = (): IMonitorState => ({ schemaVersion: 1, checks: [] });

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
   * @returns the state; empty with no problem when the row is missing, and empty with the problem when it cannot be
   *   read, parsed or validated. The problem names the cause, never the content.
   */
  async read(_path: string): Promise<IMonitorStateRead> {
    let text: string | null;
    try {
      text = await this.database.prepare(d1Statements.readState).first<string>('document');
    } catch (error) {
      return {
        state: emptyState(),
        problem: this.describe(error, 'it cannot be read'),
        revision: null,
      };
    }
    if (text === null) {
      return { state: emptyState(), problem: null, revision: null };
    }
    return this.parse(text);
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
    const document = `${JSON.stringify(state, null, 2)}\n`;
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

  private parse(text: string): IMonitorStateRead {
    let document: unknown;
    try {
      document = JSON.parse(text);
    } catch (error) {
      const reason = this.describe(error, 'unparseable');
      return { state: emptyState(), problem: `it is not valid JSON: ${reason}`, revision: null };
    }
    const validate = this.validators.state();
    if (validate(document)) {
      return { state: document, problem: null, revision: null };
    }
    const faults = (validate.errors ?? [])
      .map(
        (fault) =>
          `${fault.instancePath === '' ? 'the row' : fault.instancePath} ${fault.message ?? 'is invalid'}`,
      )
      .join('; ');
    return {
      state: emptyState(),
      problem: `it does not match the state format: ${faults}`,
      revision: null,
    };
  }

  private describe(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
}
