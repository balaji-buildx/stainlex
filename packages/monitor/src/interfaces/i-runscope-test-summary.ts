/**
 * One test in a bucket's test list from the Runscope API (raw 10 section 1.4 names the `.../tests/{id}` path).
 *
 * @remarks
 * The body's keys are UNCONFIRMED; the test's detail (with its steps) is an `IRunscopeTestExport`.
 */
export interface IRunscopeTestSummary {
  /** The test id, the `{id}` of the path. UNCONFIRMED. */
  id: string;
  /** The test name. UNCONFIRMED. */
  name?: string;
}
