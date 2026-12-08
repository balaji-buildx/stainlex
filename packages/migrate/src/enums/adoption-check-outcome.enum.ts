/**
 * What one check of `stainlex adopt` found, as the adoption report lists it.
 */
export enum AdoptionCheckOutcome {
  /** The check ran and held. */
  passed = 'passed',
  /** The check ran and did not hold. */
  failed = 'failed',
  /** The check did not run, because an earlier step refused the repository. */
  notRun = 'not run',
}
