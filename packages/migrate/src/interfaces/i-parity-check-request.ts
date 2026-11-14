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
}
