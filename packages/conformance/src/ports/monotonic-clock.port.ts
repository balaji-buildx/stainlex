/**
 * The scripted server's source of monotonic time, in milliseconds.
 *
 * @remarks
 * Request gaps are measured from these stamps, never slept against (D68). A port so a spec can hand the
 * server fixed stamps; production wires {@link PerformanceClock}. Unlike `IClock`, it gives no instant,
 * only a reading that never runs backwards, so only differences between two readings mean anything.
 */
export interface IMonotonicClock {
  /** @returns the current monotonic reading, in milliseconds. */
  nowMs(): number;
}
