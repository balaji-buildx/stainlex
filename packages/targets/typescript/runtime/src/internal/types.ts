export type PromiseOrValue<T> = T | Promise<T>;

export type HTTPMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/** A `RequestInit` whose headers are already merged into one `Headers`. */
export type FinalizedRequestInit = RequestInit & { headers: Headers };
