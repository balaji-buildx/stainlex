/**
 * The three directories one conformance run reads and writes, as operating-system paths (M2b task
 * 85, F20 acceptance 5).
 *
 * @remarks
 * The composition root hands them to the runner, so a run can be pointed at another scenarios
 * directory without touching a driver: F20 acceptance 5 proves a new scenario needs no driver change
 * by running the shipped driver on a temporary directory. Production runs use
 * `defaultConformanceDirectories`, the package's own folders.
 */
export interface IConformanceDirectories {
  /** One `<row>/<id>.yml` per scenario. */
  scenariosDirectory: string;
  /** One `<name>/` per fixture, each holding `stainless.yml`, where its build starts. */
  fixturesDirectory: string;
  /**
   * One built fixture root per fixture: the SDK, the driver and its runs (D78). It must be where the
   * fixtures' `.stainless/workspace.json` writes each SDK, so it goes with `fixturesDirectory`.
   */
  builtFixturesDirectory: string;
}
