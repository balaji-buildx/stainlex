/**
 * Where an SDK stands on Stainless's recommended maturity ladder, from its remaining diagnostics (F38).
 *
 * @remarks
 * Source: the F38 page's "First version and maturity" item, which paraphrases the Stainless publish
 * docs (https://www.stainless.com/docs/sdks/publish/, retrieved 2026-11-14 for F38). The ladder is a
 * recommendation, not a rule stainlex enforces.
 */
export enum MaturityRung {
  /** Errors remain: stay on the alpha pre-release. */
  alpha = 'alpha',
  /** No Errors, Warnings remain: stay on `0.0.x`. */
  zeroZero = '0.0.x',
  /** No Errors or Warnings, Notes remain: stay on `0.x`. */
  zeroMinor = '0.x',
  /** Nothing remains: ready for `1.0.0`. */
  stable = '1.0.0',
}
