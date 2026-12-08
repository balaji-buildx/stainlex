/**
 * How the migration ended (compatibility mode §6: it fails on any Error or Fatal).
 */
export interface IMigrationResult {
  /** How many findings are Errors or Fatals. */
  errorCount: number;
  /** How many findings are Warnings. */
  warningCount: number;
  /** Whether the command exits `1`: any unsuppressed Error or Fatal, or no report could be built. */
  isFailing: boolean;
}
