import type { IToolCommand } from '@stainlex/writer-kit';

import type { ISurfaceReader } from '../ports/surface-reader.port.js';

/**
 * One target's baseline compile check, whatever supplies the baseline tests: its tests against a new
 * build's output.
 */
export interface IBaselineCheckRequest {
  /** The target the diagnostics name. */
  readonly target: string;
  /** The target's reader, which says where its tests are and how to read the check's failures. */
  readonly reader: ISurfaceReader;
  /** The new build's output: the SDK the baseline tests are checked against. It is copied, never changed. */
  readonly newOutputDirectory: string;
  /** The target's type-check commands (F20), run in order over the new output with the tests laid over it. */
  readonly checkCommands: readonly IToolCommand[];
}
