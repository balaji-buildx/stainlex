import type { IClock } from '@stainlex/writer-kit';

/**
 * The system clock: the production adapter of the `IClock` port (architecture v2).
 *
 * @remarks
 * The only place stainlex reads wall-clock time. Anything that must not depend on when it ran, such
 * as generated output (P3), takes an `IClock` so that tests can fix it.
 */
export class SystemClock implements IClock {
  /**
   * @returns the current time.
   */
  now(): Date {
    return new Date();
  }
}
