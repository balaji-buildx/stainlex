/**
 * Where a `RunscopeApiClient` talks and who it speaks as (F48 task 951).
 */
export interface IRunscopeApiSettings {
  /** The API base URL, from `--api-url`. */
  baseUrl: string;
  /** The user's Runscope token, read from the environment variable `--token-env` names. Never logged or written. */
  token: string;
}
