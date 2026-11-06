/**
 * What `runConformance` is asked to run (F20).
 */
export interface IConformanceRequest {
  /** The target whose conformance driver runs the scenarios, such as `typescript`. */
  target: string;
  /**
   * The `--scenario` patterns, or `null` to run every scenario and audit the contract rows (MB-14).
   * Each is matched against `<row>/<id>` and `<id>`; `*` matches any run of characters except `/`.
   */
  scenarioPatterns: readonly string[] | null;
  /**
   * The JS runtime executable that runs the drivers (`--runtime`), or `null` for the Node that runs
   * stainlex. The driver compile always uses stainlex's own Node.
   */
  runtime: string | null;
}
