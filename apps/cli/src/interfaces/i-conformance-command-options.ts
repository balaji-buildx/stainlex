/**
 * The flags of `stainlex conformance`, as commander parses them (F42, MB-14).
 */
export interface IConformanceCommandOptions {
  /** `--target <t>`: the target whose conformance driver runs the scenarios. */
  target: string;
  /**
   * Every `--scenario <pattern>`, in order. Empty when none was given, which runs every scenario
   * and audits the contract rows.
   */
  scenario: string[];
  /** `--runtime <executable>`: the JS runtime that runs the drivers; absent for stainlex's own Node. */
  runtime?: string;
}
