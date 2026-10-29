/**
 * The only source of randomness.
 *
 * @remarks
 * Output is deterministic (P3), so no service calls `Math.random` itself. Randomness may only name
 * things that never reach the output, such as a temporary directory.
 */
export interface IRandom {
  /** @returns a number in `[0, 1)`. */
  nextFloat(): number;
}
