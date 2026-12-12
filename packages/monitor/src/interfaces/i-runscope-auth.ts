/**
 * A Runscope `auth` object, on a step or an environment (raw 10 section 1.2 lists Basic, OAuth 1.0, OAuth 2.0 and
 * client certificates).
 *
 * @remarks
 * `auth_type` with the value `basic`, `username` and `password` are confirmed by a real 2019 bucket export (mapping
 * page, dated 2026-12-12). The other keys and values are UNCONFIRMED: raw 10 does not give the export's names, so they
 * are the synthetic fixtures' guesses (`fixture-assumptions.json`, `shape:step.auth`, `auth.type:*`).
 */
export interface IRunscopeAuth {
  /** The kind of auth; absent on an empty `auth`. The value `basic` is confirmed. */
  auth_type?: string;
  /** Basic auth user. */
  username?: string;
  /** Basic auth password. */
  password?: string;
  /** OAuth 1.0 consumer key. UNCONFIRMED. */
  consumer_key?: string;
  /** OAuth 1.0 consumer secret. UNCONFIRMED. */
  consumer_secret?: string;
  /** OAuth 1.0 token secret. UNCONFIRMED. */
  token_secret?: string;
  /** OAuth 1.0 signature method. UNCONFIRMED. */
  signature_method?: string;
  /** OAuth 2.0 access token. UNCONFIRMED. */
  access_token?: string;
}
