import type { IClock } from '@stainlex/writer-kit';

/**
 * The production adapter of the `IClock` port for every runner entry: the global `Date`, which Node, Lambda and
 * Workers all provide.
 */
export class GlobalClock implements IClock {
  /**
   * @returns the current time.
   */
  now(): Date {
    return new Date();
  }
}
