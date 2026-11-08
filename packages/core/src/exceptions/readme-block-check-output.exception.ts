/**
 * Raised when the README block check's compiler run fails without naming a README unit, so no
 * failure can be attributed to a block (F34, Gate TS-6).
 *
 * @remarks
 * Deliberately not a `DomainException`: the check-only configs and the units are stainlex's own, and
 * the SDK already passed its lint step, so output the check cannot read (a config error, a crash, a
 * timeout) is a fault in stainlex. Reporting it as an internal fault (exit `3`) keeps a block's
 * failure from being dropped silently.
 */
export class ReadmeBlockCheckOutputException extends Error {
  /**
   * @param reason - how the run ended and the start of what it printed.
   */
  constructor(readonly reason: string) {
    super(`The README block check could not read its compiler run: ${reason}`);
    this.name = new.target.name;
  }
}
