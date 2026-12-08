import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IParityTestToolchain } from './i-parity-test-toolchain.js';
import type { IParityWriterCheck } from './i-parity-writer-check.js';

/**
 * One fixture's parity run: its SDK repository's baseline against a new SDK of one target.
 */
export interface IParityFixtureRequest {
  /** The fixture's name, written into the result. */
  fixture: string;
  /** The target both SDKs are written for, as the surface readers name it (`python`, `go`). */
  target: string;
  /** The SDK repository's working directory, which holds the baseline ref. It is only read. */
  repositoryPath: string;
  /**
   * The baseline's full ref name: R0's release tag (`refs/tags/v0.90.0`), or G0's branch
   * (`refs/heads/generated`) where it is public. A full name, so a branch can never stand in for a
   * missing tag.
   */
  baselineRef: string;
  /** The absolute path of the new SDK's root directory. It is copied, never changed. */
  headDirectory: string;
  /** The OpenAPI spec the mock server serves to both runs. */
  specPath: string;
  /** The config's idempotency header, lower case, or `null` when it names none. */
  idempotencyHeader: string | null;
  /**
   * The new SDK's target-writer type-check for a target whose suite has no compile commands of its
   * own (TypeScript), or `null` (`IParityCheckRequest.writerCheck`).
   */
  writerCheck: IParityWriterCheck | null;
  /**
   * The baseline's test toolchain, installed per tree, for a target whose suite runs on installed
   * packages (TypeScript), or `null` (`IParityCheckRequest.testToolchain`).
   */
  testToolchain: IParityTestToolchain | null;
  /** Where `parity-result.json` is written: never inside either SDK tree. */
  resultPath: string;
  /** Receives `Parity/PublicSurfaceChanged` per difference and `Parity/BaselineMissing`. */
  collector: DiagnosticCollector;
}
