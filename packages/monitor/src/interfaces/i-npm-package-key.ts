/** A `name@version` key of a `deno.lock`, split (R2). */
export interface INpmPackageKey {
  /** The package name, with its scope when it has one. */
  readonly name: string;
  /** The resolved version. */
  readonly version: string;
}
