/**
 * What a parity case checks (parity gate plan §3).
 *
 * @remarks
 * `build` is not one of the plan's four kinds: it holds the plan's §5 goal "the adapted build passes
 * its own generated tests", which no other kind expresses. Its name is to be confirmed.
 */
export enum ParityCaseKind {
  /** Both SDKs make the same call through the recording proxy, and what they do is compared. */
  wire = 'wire',
  /** Stainlex must refuse an input it cannot write, with a named diagnostic or failure. */
  refuse = 'refuse',
  /** The real SDK's own tests compile against the generated SDK (M2). */
  compile = 'compile',
  /** The generated SDK's type names match the real SDK's `api.md` (M1). */
  surface = 'surface',
  /** The adapted build succeeds, its generated tests included. */
  build = 'build',
}
