/**
 * How far a reference fixture's spec and config pairing is verified (M7 design §3.4, appendix §A).
 *
 * @remarks
 * `surfaceOnly` is the appendix's own tier value for openai-python, which is read for its public surface
 * and is never built or compared.
 */
export enum FixtureTier {
  /** Spec and config hash-verified. */
  a = 'A',
  /** Spec verified, config derived by stainlex. */
  b = 'B',
  /** Date-paired only (UNCONFIRMED pairing). */
  c = 'C',
  /** Config verified, spec UNCONFIRMED. */
  d = 'D',
  /** Read for its public surface only. */
  surfaceOnly = 'surface only',
}
