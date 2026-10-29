import type { DiagnosticSeverity } from '@stainlex/diagnostics';

/**
 * The decided tier of one `Config/NotYetHonoured` finding (F2).
 */
export interface INotYetHonouredOutcome {
  /** Warning, Error or Note, by F2's tier rules. */
  severity: DiagnosticSeverity;
  /** Why that tier, completing the diagnostic's sentence. */
  reason: string;
}
