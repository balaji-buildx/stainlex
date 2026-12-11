/**
 * A Runscope `auth` object. The `auth_type` key and its values are UNCONFIRMED (raw 10 section 1.2).
 */
export interface IRunscopeFixtureAuth {
  /** The kind of auth; absent on an empty `auth`. */
  auth_type?: string;
}
