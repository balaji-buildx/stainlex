/**
 * Why a scenario is not expected to pass for one target (F20, M5 design §3.0.4 item 3).
 */
export enum TargetExceptionKind {
  /** The scenario checks something the target does not have, such as a browser-only behaviour; it is not run. */
  notApplicable = 'notApplicable',
  /**
   * The target's writer refuses a feature the scenario's fixture needs (`Unsupported/NotYetWritten`);
   * the fixture is still built, so a build that stops refusing it is noticed.
   */
  notWritten = 'notWritten',
}
