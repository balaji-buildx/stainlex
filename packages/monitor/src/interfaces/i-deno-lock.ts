/**
 * One package of a `deno.lock`, as Deno 2.9.8 writes it for an `npm:` closure (spike 1110, F48 note of
 * 2026-12-13).
 */
export interface IDenoLockPackage {
  /** The registry's `dist.integrity` (SHA-512, SRI) of the package tarball. */
  readonly integrity: string;
  /** The bare names of the packages it depends on, each resolved to its one entry in the lock; absent when none. */
  readonly dependencies?: readonly string[];
  /** Set when the registry marks the version deprecated; carried so the lock is Deno's own output verbatim. */
  readonly deprecated?: boolean;
}

/**
 * A `deno.lock` of version `"5"`: what `deno cache --frozen` checks every download against, so a re-seed cannot
 * fetch a tarball the lock does not name (R-18).
 */
export interface IDenoLock {
  /** The lock format; `"5"` for Deno 2.9.8. */
  readonly version: string;
  /** Each specifier the libraries import, mapped to the version it resolved to. */
  readonly specifiers: Readonly<Record<string, string>>;
  /** Every package of the closure, keyed `name@version`, with the tarball integrity. */
  readonly npm: Readonly<Record<string, IDenoLockPackage>>;
}
