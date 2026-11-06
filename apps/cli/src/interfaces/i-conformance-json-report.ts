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
   * The runtime the drivers ran on, or `null` for the Node that runs stainlex. Always `null` until
   * `--runtime` lands (M2b task 84); typed `string | null` now so that change adds a value, not a
   * type (UNCONFIRMED shape).
   */
  runtime: string | null;
  /** One result per scenario run, in the scenarios' path order. */
  results: readonly IScenarioResult[];
  /** On an unfiltered run, the audited contract rows with no passing scenario; else empty. */
  uncoveredRows: readonly ContractRow[];
  /** Whether the run exits `1`: a scenario failed or a row is uncovered. */
  isFailing: boolean;
}
