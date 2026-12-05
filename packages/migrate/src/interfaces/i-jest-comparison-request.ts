import type { WireComparisonService } from '../services/wire-comparison.service.js';
import type { IJestRunReport } from './i-jest-run-report.js';
import type { IParitySuite } from './i-parity-suite.js';
import type { IWireRecording } from './i-wire-recording.js';

/**
 * Two jest runs of one baseline's suite to read into checks 1 and 3: what each sent and how its
 * command ended, and the report each wrote.
 */
export interface IJestComparisonRequest {
  /** Check 3's comparison. */
  readonly wireComparisonService: WireComparisonService;
  /** The config's idempotency header, lower case, or `null` when it names none. */
  readonly idempotencyHeader: string | null;
  /** TypeScript's suite, whose one wire command is the jest run. */
  readonly suite: IParitySuite;
  /** The recorder's recordings: the baseline SDK's run, then the new SDK's. */
  readonly recordings: readonly IWireRecording[];
  /** Each run's report, in the same order; `null` for a run that wrote none or an unreadable one. */
  readonly reports: ReadonlyArray<IJestRunReport | null>;
}
