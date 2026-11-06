import type { HeadersLike } from './headers';
import type { FinalRequestOptions } from './request-options';

export type PromiseOrValue<T> = T | Promise<T>;

export type HTTPMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** A `RequestInit` whose headers are already merged into one `Headers`. */
export type FinalizedRequestInit = RequestInit & { headers: Headers };

/** A request ready to send: what `fetch` is given, and the time limit on the attempt in milliseconds. */
export type FinalizedRequest = { req: FinalizedRequestInit; url: string; timeout: number };

/** Where a built request is sent, and the options it was built from. */
export type RequestTarget = { url: string; options: FinalRequestOptions };

/** A request body in the form `fetch` sends, and the headers its encoding adds. */
export type EncodedBody = { bodyHeaders: HeadersLike; body: RequestInit['body'] | undefined };
