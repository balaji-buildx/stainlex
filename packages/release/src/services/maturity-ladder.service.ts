import { type IDiagnostic, DiagnosticSeverity } from '@stainlex/diagnostics';

import { MaturityRung } from '../enums/maturity-rung.enum.js';
import type { IMaturityPosition } from '../interfaces/i-maturity-position.js';

/**
 * Places an SDK on the maturity ladder from the diagnostics a lint run left (F38).
 *
 * @remarks
 * The ladder is the one the F38 page paraphrases from the Stainless publish docs
 * (https://www.stainless.com/docs/sdks/publish/): alpha while Errors remain, `0.0.x` while Warnings
 * remain, `0.x` while unacknowledged Notes remain, `1.0.0` once clean. Two readings are UNCONFIRMED
 * (the docs were not re-fetched for this task): "unacknowledged" is taken as "not suppressed by
 * `diagnostics.ignored`", which is what the diagnostics the caller passes already are, and a Fatal
 * counts as an Error.
 */
export class MaturityLadderService {
  /**
   * Finds the rung.
   *
   * @param diagnostics - the findings a lint run kept, after `diagnostics.ignored` was applied.
   * @returns the rung, and how many findings of each severity are left.
   */
  placeOnLadder(diagnostics: readonly IDiagnostic[]): IMaturityPosition {
    const countOf = (...severities: readonly DiagnosticSeverity[]): number =>
      diagnostics.filter((diagnostic) => severities.includes(diagnostic.severity)).length;
    const errorCount = countOf(DiagnosticSeverity.error, DiagnosticSeverity.fatal);
    const warningCount = countOf(DiagnosticSeverity.warning);
    const noteCount = countOf(DiagnosticSeverity.note);
    return {
      rung: this.pickRung(errorCount, warningCount, noteCount),
      errorCount,
      warningCount,
      noteCount,
    };
  }

  /**
   * Picks the lowest rung a remaining finding holds the SDK on.
   *
   * @param errorCount - Errors and Fatals left.
   * @param warningCount - Warnings left.
   * @param noteCount - Notes left.
   * @returns the rung.
   */
  private pickRung(errorCount: number, warningCount: number, noteCount: number): MaturityRung {
    if (errorCount > 0) {
      return MaturityRung.alpha;
    }
    if (warningCount > 0) {
      return MaturityRung.zeroZero;
    }
    return noteCount > 0 ? MaturityRung.zeroMinor : MaturityRung.stable;
  }
}
