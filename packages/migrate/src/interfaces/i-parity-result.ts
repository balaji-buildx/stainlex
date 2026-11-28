import type { IParityComparison } from './i-parity-comparison.js';

/**
 * One fixture's parity result, as `parity-result.json` holds it (M7 design §3.4).
 */
export interface IParityResult extends IParityComparison {
  /** The fixture's name. */
  fixture: string;
  /** The target the fixture's SDK is written for (`python`, `go`). */
  target: string;
  /** The baseline's full ref name: R0's release tag, or G0's `generated` branch where public. */
  baselineRef: string;
  /** The commit the baseline ref names, or `null` when the repository has no such ref. */
  baselineRevision: string | null;
  /** Whether every check ran and none found a difference. */
  hasParity: boolean;
}
