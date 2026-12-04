import type { ContractRow, IScenarioResult } from '@stainlex/core';

/**
 * What `stainlex conformance --format json` prints (F42, MB-14).
 *
 * @remarks
 * A document of its own, not the build and lint result: no pipeline stage ran and there are no
 * diagnostics. Keys are written in this order. Its schema is `conformanceResultSchema`, one of the
 * documents `stainlex schema --result` accepts.
 */
export interface IConformanceJsonReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
  /** The target that was run. */
  target: string;
  /**
   * The runtime the drivers ran on, as `<name> <--version output>` such as `bun 1.2.19`, or `null`
   * for the Node that runs stainlex (UNCONFIRMED shape).
   */
  runtime: string | null;
  /**
   * One result per scenario run, in the scenarios' path order, without `rerunCount`: the result
   * schema is closed, so a new key needs a result schema version of its own (F42, ruling OM-5). A
   * re-run is printed on the pretty verdict line only.
   */
  results: ReadonlyArray<Omit<IScenarioResult, 'rerunCount'>>;
  /** On an unfiltered run, the audited contract rows with no passing scenario; else empty. */
  uncoveredRows: readonly ContractRow[];
  /**
   * On an unfiltered run, the audited contract rows whose every scenario is excepted for the target
   * (`notApplicable` or `notWritten`); else empty (M5 task 401).
   */
  exceptedRows: readonly ContractRow[];
  /** Whether the run exits `1`: a scenario failed or a row is uncovered. */
  isFailing: boolean;
}
