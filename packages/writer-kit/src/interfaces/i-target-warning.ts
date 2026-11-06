/**
 * A Warning a target writer raises about what it writes, found before anything is written, beside
 * the shapes it cannot write (`IUnwritableShape`).
 *
 * @remarks
 * Unlike a shape, a warning never stops the target from being built: core raises it at Warning
 * severity and builds the target as usual. Today the only code is the stainlex-only
 * `Test/ValueOmitted` (F35, D4): a test value with no valid derivation was left out of a test, or
 * the test was generated as skipped.
 */
export interface ITargetWarning {
  /** The catalogued diagnostic code, for example `Test/ValueOmitted`. */
  code: string;
  /** The JSON pointer of the spec node it comes from, which locates the finding, or `null`. */
  specPointer: string | null;
  /** What happened, naming its subject, for example `method pets.create: tag … is left out`. */
  description: string;
}
