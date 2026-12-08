/**
 * One `.stats.yml` hash and the candidate's raw-byte MD5 that rung 2 compares it with.
 */
export interface IHashComparison {
  /** The `.stats.yml` key: `config_hash` or `openapi_spec_hash`. */
  key: string;
  /** Its value in G0's `.stats.yml`, or `null` when the key is absent. */
  expected: string | null;
  /** The candidate's MD5. */
  actual: string;
  /** What was hashed, for the message: `config` or `spec`. */
  of: string;
}
