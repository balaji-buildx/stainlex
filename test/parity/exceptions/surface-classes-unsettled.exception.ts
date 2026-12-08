/**
 * The surface classifier's passes did not settle: a row's class still changed when the pass bound
 * was reached, so twin conditions borrow from each other in a cycle. A rule table bug, never a
 * difference between the SDKs.
 */
export class SurfaceClassesUnsettledException extends Error {
  /**
   * @param passCount - the passes run.
   * @param unsettledSymbols - the rows whose class still changed in the last pass.
   */
  constructor(
    readonly passCount: number,
    readonly unsettledSymbols: readonly string[],
  ) {
    super(
      `The surface classes did not settle after ${String(passCount)} passes: ${unsettledSymbols.join(', ')} still change, so twin conditions borrow from each other in a cycle.`,
    );
    this.name = 'SurfaceClassesUnsettledException';
  }
}
