/** One `npm:` script library, as `denoPins` pins it. */
export interface IDenoLibrary {
  /** The specifier Deno resolves, such as `npm:chai@4.3.8`. */
  readonly specifier: string;
  /** The registry's `dist.integrity` (SHA-512, SRI) of the package tarball. */
  readonly integrity: string;
}
