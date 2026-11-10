/**
 * Types the runtime names in its public signatures under a module of their own, so a declaration that
 * needs one imports it from here rather than relying on a global name.
 *
 * These are types only: nothing here exists at run time.
 */

/** A web `ReadableStream`, as the global of that name declares it. */
type _ReadableStream<R = unknown> = globalThis.ReadableStream<R>;

export type { _ReadableStream as ReadableStream };
