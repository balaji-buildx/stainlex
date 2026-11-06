/**
 * What `runConformance` is asked to run (F20).
 */
export interface IConformanceRequest {
  /** The target whose conformance driver runs the scenarios, such as `typescript`. */
  target: string;
  /** The scenario ids to run, or `null` to run every scenario. */
  scenarioIds: readonly string[] | null;
}
