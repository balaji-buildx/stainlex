import type { IRefusingCode } from './i-build-refusal.js';

/**
 * Why the build wrote no new Python SDK for a parity fixture: what the Python parity proof (task 634)
 * records instead of a parity result, as one fix row per refusing code.
 */
export interface IPythonBuildRefusal {
  /** The fixture matrix row's `id`. */
  fixture: string;
  /** How the SDK was built: core's one-writer Python pipeline, since `stainlex build` skips Python. */
  route: string;
  /** Each refusing (error or fatal) code with how often it was raised, sorted by code. */
  refusingCodes: IRefusingCode[];
}
