import type { IIntegrationConflict } from '@stainlex/repo';

/**
 * Step 5 of `stainlex adopt`: G1 on `generated`, and D on the integrated branch as N1 or, on a
 * conflict, the branches of the one adoption conflict review.
 */
export interface IAdoptionIntegration {
  /** G0: the last Stainless commit on `generated`, G1's only parent. */
  baseGenerated: string;
  /** G1: tree T1, authored by the bot, with the three trailers; `generated` points at it. */
  adoptedGenerated: string;
  /** N0: the integrated tip before adoption. */
  baseIntegrated: string;
  /** N1: G1 cherry-picked onto N0, carrying `Stainlex-Generated-Commit: <G1>`; `null` on a conflict. */
  adoptedIntegrated: string | null;
  /** The pick's conflict, whose branches now exist for the one review; `null` when D applied. */
  conflict: IIntegrationConflict | null;
  /** The paths the AST merge settled in the pick, sorted; empty on a conflict. */
  resolvedPaths: readonly string[];
}
