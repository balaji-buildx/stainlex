import type { NormalizerDifferenceKind } from '../enums/normalizer-difference-kind.enum.js';

/**
 * One documented difference between normalizer V1 and V2: what V1 does that V2 does not (F7, D34,
 * D42).
 *
 * @remarks
 * A pinned difference is reproduced by V1, fixed by V2, and raises `Schema/NormalizerV1Difference`
 * wherever V1 changes the output. An unpinned one has no source saying what output it changes
 * (D38), so V1 and V2 behave alike for it until one does.
 */
export interface INormalizerDifference {
  /** The documented bug. */
  kind: NormalizerDifferenceKind;
  /**
   * What V1 does and V2 does instead, as the end of a sentence that opens "normalizer v1 ", so a
   * finding can quote it: `writes a $ref'd schema that is not a model as its own inline type at
   * each use; normalizer v2 writes one shared type`.
   */
  summary: string;
  /** Whether a source pins the output it changes, so V1 and V2 differ for it. */
  isPinned: boolean;
}
