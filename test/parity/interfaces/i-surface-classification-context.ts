/** The name sets a classification rule's `api.md` and twin conditions read (see `ISurfaceClassificationRule`). */
export interface ISurfaceClassificationContext {
  /** The reference's `api.md` type names that no spec component names. */
  namesWithoutComponent: ReadonlySet<string>;
  /** The last name of every path the generated SDK exports. */
  generatedNames: ReadonlySet<string>;
  /** Every path the generated SDK exports, for the numbered twin condition. */
  generatedPaths: ReadonlySet<string>;
}
