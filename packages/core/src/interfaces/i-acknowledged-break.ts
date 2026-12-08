import type { IDiagnostic } from '@stainlex/diagnostics';

/**
 * A break the owner accepted: a `diagnostics.ignored` entry matched it, so it no longer fails the
 * check (F41 acceptance 5).
 */
export interface IAcknowledgedBreak {
  /** The break as it was raised. */
  diagnostic: IDiagnostic;
  /** Why the owner accepts it, or `null` when the entry gives no reason. */
  reason: string | null;
}
