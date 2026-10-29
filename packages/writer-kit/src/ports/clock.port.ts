/**
 * The only source of the current time.
 *
 * @remarks
 * Output is deterministic (P3), so no service reads `Date` itself. Production wires the system
 * clock; tests wire a fixed one.
 */
export interface IClock {
  /** @returns the current instant. */
  now(): Date;
}
