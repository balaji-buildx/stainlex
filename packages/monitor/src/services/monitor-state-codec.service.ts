import type { IMonitorCheckState } from '../interfaces/i-monitor-check-state.js';
import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';
import type { ISchemaValidatorSource } from '../ports/schema-validator-source.port.js';

/** The empty state: what a missing or unreadable state reads as. */
export const emptyState = (): IMonitorState => ({ schemaVersion: 1, checks: [] });

/**
 * Turns the monitor's state into its stored text and back (F48, design §7, appendix C.1), so every store keeps the
 * same bytes: LF, two-space indent, checks sorted by name, keys in a fixed order.
 */
export class MonitorStateCodec {
  /** @param validators - gives the state's validator. */
  constructor(private readonly validators: ISchemaValidatorSource) {}

  /**
   * Gives the stored text of a state.
   *
   * @param state - the state to keep.
   * @returns the text, ending in one LF.
   */
  encode(state: IMonitorState): string {
    const ordered: IMonitorState = {
      schemaVersion: 1,
      checks: state.checks
        .map((check) => this.orderKeys(check))
        .sort((left, right) => (left.name < right.name ? -1 : 1)),
    };
    return `${JSON.stringify(ordered, null, 2)}
`;
  }

  /**
   * Reads a state from its stored text.
   *
   * @param text - the stored text.
   * @param revision - the store's revision of that text, `null` for a store without one.
   * @returns the state; empty with the problem when the text is not JSON or does not match the state format. The
   *   problem names the cause, never the content.
   */
  decode(text: string, revision: string | null): IMonitorStateRead {
    let document: unknown;
    try {
      document = JSON.parse(text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unparseable';
      return { state: emptyState(), problem: `it is not valid JSON: ${reason}`, revision };
    }
    const validate = this.validators.state();
    if (validate(document)) {
      return { state: document, problem: null, revision };
    }
    const faults = (validate.errors ?? [])
      .map(
        (fault) =>
          `${fault.instancePath === '' ? 'the file' : fault.instancePath} ${fault.message ?? 'is invalid'}`,
      )
      .join('; ');
    return {
      state: emptyState(),
      problem: `it does not match the state format: ${faults}`,
      revision,
    };
  }

  private orderKeys(check: IMonitorCheckState): IMonitorCheckState {
    return {
      name: check.name,
      lastRunAt: check.lastRunAt,
      lastStatus: check.lastStatus,
      consecutiveFailures: check.consecutiveFailures,
      failingSince: check.failingSince,
      scheduleIntervalMs: check.scheduleIntervalMs,
    };
  }
}
