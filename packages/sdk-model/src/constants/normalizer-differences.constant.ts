import { NormalizerDifferenceKind } from '../enums/normalizer-difference-kind.enum.js';
import type { INormalizerDifference } from '../interfaces/i-normalizer-difference.js';

/**
 * The six documented differences between normalizer V1 and V2, in the order the editions
 * reference lists them for edition `2026-05-06` (F7, D34, D42).
 *
 * @remarks
 * - Source: https://www.stainless.com/docs/reference/editions/, retrieved 2026-11-01. It names the
 *   six fixes, gives no example of their output, and ends its list with "etc.", so undocumented
 *   differences may remain (`Config/NormalizerV2Unverified`, D34).
 * - Pinned (M1b task 27): `inconsistentSimplification`, as merging a `$ref`'d union's variants into
 *   the enclosing union; the kind is the nearest of the six to a simplification applied only
 *   sometimes, and no source maps it (UNCONFIRMED, D38; M75 stands).
 * - Pinned (M1a task 17): `duplicatedInlinedTypes` and `genericMetadataWins`. The second is scoped
 *   by the Anthropic 0.85.0 SDK, which is V1 output: a property written `anyOf: [{$ref}, {type:
 *   null}]` documents the referenced schema's description, while one written `{$ref, description}`
 *   keeps its own (UNCONFIRMED beyond those two forms, D38). The isaacus SDKs add a third: a property
 *   written `oneOf: [{inline, description}, {type: null}]` beside its own description documents the
 *   variant's (432-D).
 * - Unpinned: the other three. No source shows what output they change, so V1 and V2 behave alike
 *   for them (D38). The parity cost of each is in the task 17 report.
 */
export const normalizerDifferences: readonly INormalizerDifference[] = [
  {
    kind: NormalizerDifferenceKind.changedMeaning,
    summary: 'can change the meaning of the spec; normalizer v2 keeps it (cases unknown)',
    isPinned: false,
  },
  {
    kind: NormalizerDifferenceKind.inconsistentSimplification,
    summary:
      "merges the variants of a $ref'd union into the enclosing union; normalizer v2 keeps the reference (other cases unknown)",
    isPinned: true,
  },
  {
    kind: NormalizerDifferenceKind.duplicatedInlinedTypes,
    summary:
      "writes a $ref'd schema that is not a model as its own inline type at each use; normalizer v2 writes one shared type",
    isPinned: true,
  },
  {
    kind: NormalizerDifferenceKind.droppedIntersectionMembers,
    summary: 'can drop entries of a complex intersection; normalizer v2 keeps them (cases unknown)',
    isPinned: false,
  },
  {
    kind: NormalizerDifferenceKind.orphanedDiagnosticLocations,
    summary: 'can lose the spec location of a diagnostic; normalizer v2 keeps it (cases unknown)',
    isPinned: false,
  },
  {
    kind: NormalizerDifferenceKind.genericMetadataWins,
    summary:
      "documents a nullable reference with the referenced schema's description; normalizer v2 keeps the property's own",
    isPinned: true,
  },
];
