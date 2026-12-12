import type { IMonitorCheckState } from './i-monitor-check-state.js';

/**
 * The state file, `--state` (default `.stainlex/monitor-state.json`; F48, appendix C.1, design §7).
 *
 * @remarks
 * Names, times and statuses only: no secret and no response body. Written after delivery, whatever its result
 * (decision U-7), and Ajv-validated on read; a file that does not validate is treated as empty.
 */
export interface IMonitorState {
  /** The format's version; `1` is the only one. */
  schemaVersion: 1;
  /** One entry per check that has run, sorted by name. */
  checks: IMonitorCheckState[];
}
