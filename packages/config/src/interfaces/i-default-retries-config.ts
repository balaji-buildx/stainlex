/**
 * `client_settings.default_retries`: the generated client's retry policy (F12, M2a task 28).
 * Unconfirmed name.
 *
 * @remarks
 * A key left out keeps F12's default for it (2 retries, 0.5 s, 8 s).
 */
export interface IDefaultRetriesConfig {
  /** Retries after the first attempt; `0` turns retrying off. */
  readonly max_retries?: number;
  /** The backoff delay before the first retry, in seconds. */
  readonly initial_delay_seconds?: number;
  /** The ceiling on any one backoff delay, in seconds. */
  readonly max_delay_seconds?: number;
}
