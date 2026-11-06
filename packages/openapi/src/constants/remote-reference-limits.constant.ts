/**
 * The bounds on fetching one remote `$ref` document under `--allow-remote-refs` (D35).
 *
 * @remarks
 * The values are stainlex's own (the builder's call in the M1a spec plan); Stainless documents no
 * equivalent. A spec arrives in untrusted pull requests, so each bound turns a hostile or broken
 * server into a `Schema/ExternalReference` finding instead of a hung or exhausted run. The same
 * trust model confines local file `$ref`s to the repository that holds the root spec
 * (`ReferenceBoundaryService`, D51):
 * - `maxBytes` (10 MiB) is counted while the body streams, because `Content-Length` can lie or be
 *   absent;
 * - `timeoutMs` (30 s) covers the whole fetch, every redirect hop included;
 * - `maxRedirects` (5) stops a redirect loop.
 */
export const remoteReferenceLimits = { maxBytes: 10_485_760, timeoutMs: 30_000, maxRedirects: 5 };
