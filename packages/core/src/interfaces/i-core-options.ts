import type { IClock, IRandom } from '@stainlex/writer-kit';

/**
 * The ports a front end binds when it creates the pipeline.
 *
 * @remarks
 * A front end passes `SystemClock` and `CryptoRandom`; tests pass fixed fakes, so a run is
 * reproducible end to end (P3).
 */
export interface ICoreOptions {
  /** The only source of time. */
  clock: IClock;
  /** The only source of randomness. */
  random: IRandom;
}
