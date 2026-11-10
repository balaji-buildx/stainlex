import type { HeadersLike } from './headers';

export type PromiseOrValue<T> = T | Promise<T>;

export type HTTPMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** A `RequestInit` whose headers are already merged into one `Headers`. */
export type FinalizedRequestInit = RequestInit & { headers: Headers };

/**
 * The extra `fetch` options a caller may give, on the client or on one call: any `RequestInit` option
 * of the runtime, such as `keepalive` or `cache`. `body`, `headers`, `method` and `signal` are left
 * out, because the client sets them on every request.
 *
 * The exclusion is compile-time only. A JavaScript caller that passes `headers` or `body` here
 * replaces the built value, `headers: undefined` included, as in the reference SDK; `method` and
 * `signal` are set again when the attempt is sent.
 */
export type MergedRequestInit = RequestInit &
  Partial<Record<'body' | 'headers' | 'method' | 'signal', never>>;

/** A request body in the form `fetch` sends, and the headers its encoding adds. */
export type EncodedBody = { bodyHeaders: HeadersLike; body: RequestInit['body'] | undefined };
