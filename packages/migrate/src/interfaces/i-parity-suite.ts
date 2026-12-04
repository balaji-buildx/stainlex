import type { IToolCommand } from '@stainlex/writer-kit';

import type { ParityTestRunner } from '../enums/parity-test-runner.enum.js';

/**
 * How one target's baseline tests are compiled and run for parity checks 1 and 3.
 */
export interface IParitySuite {
  /** The target, as the surface readers name it (`python`, `go`, `typescript`). */
  readonly target: string;
  /** The runner the wire commands run, which decides how their output is read. */
  readonly testRunner: ParityTestRunner;
  /**
   * Check 1's compile step: the target's baseline type-check commands (M6, F41); `null` when the
   * new SDK's own writer check compiles the tests (TypeScript, `IParityCheckRequest.writerCheck`),
   * whose check-only configs need the SDK model the new SDK was written from.
   */
  readonly checkCommands: readonly IToolCommand[] | null;
  /** Check 1's run on the mock and check 3's recording: the suite's commands (task 630). */
  readonly wireCommands: readonly IToolCommand[];
  /**
   * The baseline's other files the suite reads, as patterns on forward-slash paths relative to the
   * SDK's root: laid over the new SDK's tree in place of its own, so both trees run the baseline's
   * tests on the baseline's suite configuration (TypeScript's `jest.config.*` and the fixtures under
   * `tests/`). Empty when the test layout's files are all the suite reads.
   */
  readonly baselineSuiteFiles: readonly RegExp[];
  /** Variables every wire command gets besides the proxy's origin. Empty when none. */
  readonly environment: Readonly<Record<string, string>>;
}
