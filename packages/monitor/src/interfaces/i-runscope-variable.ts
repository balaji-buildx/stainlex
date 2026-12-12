/**
 * A variable extraction of a Runscope step, for example `{source: response_json, property: deck_id, name:
 * currentDeckId}` (raw 10 sections 1.2 and 1.4).
 */
export interface IRunscopeVariable {
  /** Where the value is read; the same enum as an assertion's source. */
  source: string;
  /** The JSON path, header name or similar. */
  property?: string;
  /** The variable that receives the value; a real export may write `null`, and the extraction is then not written. */
  name: string | null;
}
