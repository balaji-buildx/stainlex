/**
 * What a scenario expects the client's log to hold, when its client sets `captureLogs` (F18
 * contract 8). Each text is matched as a substring of the driver's recorded lines.
 */
export interface IExpectedLogs {
  /** Texts each of which some line must contain, such as `sending request`. */
  present?: string[];
  /** Texts no line may contain, such as a credential's value. */
  absent?: string[];
}
