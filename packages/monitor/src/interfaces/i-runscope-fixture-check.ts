/**
 * An assertion or a variable extraction of a Runscope export step (raw 10 section 1.4).
 */
export interface IRunscopeFixtureCheck {
  /** The source: an assertion's or an extraction's. */
  source: string;
  /** The comparison; assertions only. */
  comparison?: string;
  /** The JSON path, header name or similar. */
  property?: string;
  /** The compared value; assertions only. */
  value?: string | number;
  /** The variable that receives the value; extractions only. */
  name?: string;
}
