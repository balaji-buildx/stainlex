import type { IDriverCallOutcome } from './i-driver-call-outcome';
import type { IPreparedCall } from './i-prepared-call';

/**
 * What running a call in one mode produced. Unconfirmed name.
 */
export interface IModeRun {
  /** How the call ended; `{}` when a fault stopped it. */
  outcome: IDriverCallOutcome;
  /** The fault, when the SDK lacks what the mode needs. */
  fault?: string;
}

/**
 * Runs a prepared call in one mode. Unconfirmed name.
 */
export type ModeRunner = (prepared: IPreparedCall) => Promise<IModeRun>;
