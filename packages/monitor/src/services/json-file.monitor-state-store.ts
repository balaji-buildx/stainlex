import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { Ajv, type ValidateFunction } from 'ajv';

import type { IMonitorCheckState } from '../interfaces/i-monitor-check-state.js';
import type { IMonitorState } from '../interfaces/i-monitor-state.js';
import type { IMonitorStateRead } from '../interfaces/i-monitor-state-read.js';
import type { IMonitorStateStore } from '../ports/monitor-state-store.port.js';
import { monitorStateSchema } from '../schemas/monitor-state.schema.js';

/** The empty state: what a missing or unreadable file reads as. */
const emptyState = (): IMonitorState => ({ schemaVersion: 1, checks: [] });

/**
 * Keeps the monitor's state in one JSON file (F48, design §7, appendix C.1): LF, two-space indent, checks sorted
 * by name, written to `<file>.tmp` and renamed so a crash never leaves half a file.
 */
export class JsonFileMonitorStateStore implements IMonitorStateStore {
  private readonly validate: ValidateFunction<IMonitorState> = new Ajv({
    allErrors: true,
    allowUnionTypes: true,
  }).compile<IMonitorState>(monitorStateSchema);

  /**
   * Reads the state.
   *
   * @param path - the state file.
   * @returns the state; empty with no problem when the file is missing (lost state is never an error), and empty
   *   with the problem when it cannot be read, parsed or validated. The problem names the cause, never the content.
   */
  read(path: string): IMonitorStateRead {
    let text: string;
    try {
      text = readFileSync(path, 'utf8');
    } catch (error) {
      const isMissing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
      const reason = error instanceof Error ? error.message : 'it cannot be read';
      return { state: emptyState(), problem: isMissing ? null : reason };
    }
    return this.parse(text);
  }

  /**
   * Writes the state, replacing the file whole.
   *
   * @param path - the state file; its directory is created when missing.
   * @param state - the state to keep.
   */
  write(path: string, state: IMonitorState): void {
    const ordered: IMonitorState = {
      schemaVersion: 1,
      checks: state.checks
        .map((check) => this.orderKeys(check))
        .sort((left, right) => (left.name < right.name ? -1 : 1)),
    };
    const temporaryPath = `${path}.tmp`;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(temporaryPath, `${JSON.stringify(ordered, null, 2)}\n`, 'utf8');
    renameSync(temporaryPath, path);
  }

  private parse(text: string): IMonitorStateRead {
    let document: unknown;
    try {
      document = JSON.parse(text);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unparseable';
      return { state: emptyState(), problem: `it is not valid JSON: ${reason}` };
    }
    if (this.validate(document)) {
      return { state: document, problem: null };
    }
    const faults = (this.validate.errors ?? [])
      .map(
        (fault) =>
          `${fault.instancePath === '' ? 'the file' : fault.instancePath} ${fault.message ?? 'is invalid'}`,
      )
      .join('; ');
    return { state: emptyState(), problem: `it does not match the state format: ${faults}` };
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
