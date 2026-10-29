import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * What one edition switch changes, and who honours it: how a switch that is on is reported while
 * nothing in stainlex honours it yet.
 */
export interface IEditionSwitchDefinition {
  /** The behaviour the switch turns on, as a sentence opening: `Per-endpoint security`. */
  behaviour: string;
  /** The features that will honour it, as written in a finding: `F11`, `F21 and F34`. */
  features: string;
  /**
   * The severity of the `Config/NotYetHonoured` raised while it is on and not honoured.
   *
   * @remarks
   * Error when building anyway would be silently wrong output (G11), Warning otherwise (G43).
   */
  severity: DiagnosticSeverity;
}
