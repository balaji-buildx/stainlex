import { DriftClass } from '../enums/drift-class.enum.js';

/**
 * G1's subject: a Conventional Commit type that does not bump the version (repo adoption §4 step 4;
 * M7 design §3.3 step 5, which gives this exact text).
 */
export const adoptionCommitSubject = 'chore(internal): adopt stainlex generator';

/** The drift classes in the order G1's body counts them, so the body is the same on every run (P3). */
export const driftSummaryOrder: readonly DriftClass[] = [
  DriftClass.cosmetic,
  DriftClass.internal,
  DriftClass.scaffolding,
  DriftClass.publicSurface,
];

/** Each drift class as G1's body names it. */
export const driftClassLabels: Readonly<Record<DriftClass, string>> = {
  [DriftClass.cosmetic]: 'cosmetic',
  [DriftClass.internal]: 'internal',
  [DriftClass.scaffolding]: 'scaffolding',
  [DriftClass.publicSurface]: 'public surface',
};
