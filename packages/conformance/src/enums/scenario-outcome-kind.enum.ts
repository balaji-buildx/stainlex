/**
 * How one scenario ended against one target: the five outcomes of the conformance report (F20, M5
 * design §3.0.4 item 3).
 */
export enum ScenarioOutcomeKind {
  /** The scenario ran and met its own expectation. */
  pass = 'pass',
  /** The scenario failed, or a `targetExceptions` entry is stale (`Conformance/ExceptionNowPasses`). */
  fail = 'fail',
  /** The scenario ran under a selected divergence and met the divergence's expectation. */
  divergence = 'divergence',
  /** The scenario carries a `notApplicable` exception for the target, so it was not run. */
  notApplicable = 'notApplicable',
  /** The scenario carries a `notWritten` exception, and its fixture's build was refused. */
  notWritten = 'notWritten',
}
