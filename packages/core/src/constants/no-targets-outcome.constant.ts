import type { ITargetsOutcome } from '../interfaces/i-targets-outcome.js';

/** The target fields of a run that ends before the write-targets stage writes anything. */
export const noTargetsOutcome: ITargetsOutcome = {
  writtenTargets: [],
  failedTargets: [],
  error: null,
};
