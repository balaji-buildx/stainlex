import type { IDriverCallOutcome } from './i-driver-call-outcome';

/**
 * What running a call in one mode produced. Unconfirmed name.
 */
export interface IModeRun {
  /** How the call ended; `{}` when a fault stopped it. */
  outcome: IDriverCallOutcome;
  /** The fault, when the SDK lacks what the mode needs. */
  fault?: string;
}
