/**
 * How one attempt of a scenario ended (unconfirmed name).
 */
export interface IScenarioAttempt {
  /** One sentence per failure; empty means the attempt passed. */
  failures: string[];
  /** Whether a gap failed its band in a way an event-loop stall may explain, so a re-run may settle it. */
  isStallInconclusive: boolean;
}
