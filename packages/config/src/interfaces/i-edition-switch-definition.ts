import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * What one edition switch changes, and who honours it: how a switch that is on is reported while
 * nothing in stainlex honours it yet, and whether something now does.
 */
export interface IEditionSwitchDefinition {
  /** The behaviour the switch turns on, as a sentence opening: `Per-endpoint security`. */
  behaviour: string;
  /** The features that will honour it, as written in a finding: `F11`, `F7`. */
  features: string;
  /**
   * The severity of the `Config/NotYetHonoured` raised while it is on, not honoured, and would
   * change a generated target's output. It is a Note when no generated output would change (G51).
   *
   * @remarks
   * F2's tier rule decides it: Error when the switch would change the output of a target stainlex
   * is generating (G49), which every M0 switch does.
   */
  severity: DiagnosticSeverity;
  /**
   * Whether a feature honours the switch, so being on is no longer `Config/NotYetHonoured`.
   *
   * @remarks
   * The honouring feature reads the switch through `EditionService.isSwitchOn`.
   */
  isHonoured: boolean;
}
