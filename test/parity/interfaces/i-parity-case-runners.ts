import type { CompileRunner } from '../compile-runner.js';
import type { SurfaceRunner } from '../surface-runner.js';
import type { WireRunner } from '../wire-runner.js';

/**
 * The runner of each parity case kind that needs one of its own.
 */
export interface IParityCaseRunners {
  /** Runs wire cases. */
  wire: WireRunner;
  /** Runs surface cases. */
  surface: SurfaceRunner;
  /** Runs the compile case. */
  compile: CompileRunner;
}
