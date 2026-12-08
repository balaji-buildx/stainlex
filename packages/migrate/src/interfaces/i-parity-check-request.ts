import type { IParityTestToolchain } from './i-parity-test-toolchain.js';
import type { IParityWriterCheck } from './i-parity-writer-check.js';

/**
 * What `adopt` asks the parity checks to compare: one target's SDK as G0 holds it against T1.
 */
export interface IParityCheckRequest {
  /** The target both trees are written for, as the surface readers name it (`typescript`). */
  target: string;
  /** The absolute path of the baseline SDK's root directory: G0's tree. */
  baselineDirectory: string;
  /** The absolute path of the new SDK's root directory: T1's tree. */
  headDirectory: string;
  /** The OpenAPI spec the mock server serves to checks 1 and 3: the pinned spec T1 was built from. */
  specPath: string;
  /**
   * The header carrying a generated idempotency key, lower case, as the config's
   * `client_settings.idempotency.header` names it; `null` when it names none.
   */
  idempotencyHeader: string | null;
  /**
   * The new SDK's target-writer type-check, which check 1's compile step runs for a target whose
   * suite has no compile commands of its own (TypeScript); `null` when the caller has no SDK model
   * to build its configs from, so checks 1 and 3 do not run for such a target. A target whose suite
   * compiles its own tests (Python, Go) never reads it.
   */
  writerCheck: IParityWriterCheck | null;
  /**
   * The baseline's test toolchain, installed once per tree, which a suite that runs on installed
   * packages (TypeScript's jest) needs; `null` when the caller has none, so for such a target
   * check 1 stops after its compile step and check 3 does not run.
   */
  testToolchain: IParityTestToolchain | null;
}
