/**
 * An HTTP verb the config derivation reads, lower-case, as it is both a key of a spec path and the
 * first word of a `stainless.yml` method.
 */
export type BenchmarkHttpVerb = 'get' | 'post' | 'put' | 'patch' | 'delete';
