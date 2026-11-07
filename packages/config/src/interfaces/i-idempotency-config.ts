/**
 * `client_settings.idempotency`: how the generated client sends idempotency keys (F12 contract 7,
 * M2a task 29). Unconfirmed name.
 *
 * @remarks
 * Without `header`, no key is sent.
 */
export interface IIdempotencyConfig {
  /** The header a non-GET request sends its idempotency key in, such as `Idempotency-Key`. */
  readonly header?: string;
}
