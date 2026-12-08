import type { IAssistProvider } from '@stainlex/bootstrap';
import type { IConformanceDirectories } from '@stainlex/conformance';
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
  /**
   * The scenarios, fixtures and built fixtures `runConformance` uses; left out, the conformance
   * package's own (`defaultConformanceDirectories`). Only a test passes others: F20 acceptance 5 runs
   * the shipped driver on a temporary scenarios directory to prove a new scenario needs no driver
   * change (M2b task 85).
   */
  conformanceDirectories?: IConformanceDirectories;
  /**
   * The providers `init` may ask for extra comment lines (D13). Left out, there are none and `init`
   * calls nothing; stainlex ships no provider, so only a test passes one.
   */
  assistProviders?: readonly IAssistProvider[];
}
