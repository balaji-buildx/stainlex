/** The name sets a classification rule's `api.md` condition reads (see `ISurfaceClassificationRule`). */
export interface ISurfaceClassificationContext {
  /** The reference's `api.md` type names that no spec component names. */
  namesWithoutComponent: ReadonlySet<string>;
  /** The last name of every path the generated SDK exports. */
  generatedNames: ReadonlySet<string>;
}
