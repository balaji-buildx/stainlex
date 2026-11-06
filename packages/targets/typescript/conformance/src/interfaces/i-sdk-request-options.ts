import type { JsonValue } from './i-json-value';

/**
 * The per-request options object the driver passes as a method's last argument: the mapped request
 * options, plus the `signal` of an `abortAfterMs` call. Unconfirmed name.
 */
export type ISdkRequestOptions = Readonly<Record<string, JsonValue | AbortSignal>>;
