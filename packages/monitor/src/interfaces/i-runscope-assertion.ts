/**
 * An assertion of a Runscope step (raw 10 sections 1.2 and 1.4). Only `equal`, `equal_number`,
 * `is_less_than_or_equal` and the sources `response_status`, `response_json`, `response_time` are confirmed; the
 * other enum names are UNCONFIRMED (see `fixture-assumptions.json`), so both are plain strings here.
 */
export interface IRunscopeAssertion {
  /** Where the value is read: `response_status`, `response_json`, `response_time` and others. */
  source: string;
  /** How it is compared: `equal`, `equal_number`, `is_less_than_or_equal` and others. */
  comparison: string;
  /** The JSON path, header name or similar; may be empty. */
  property?: string;
  /**
   * The compared value; a string or a number. A real export writes `null` for a comparison that takes none, read as
   * absent.
   */
  value?: string | number | null;
}
