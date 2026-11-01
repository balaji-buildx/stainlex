/**
 * A documented bug of Stainless's V1 OpenAPI normalizer, which the V2 normalizer (edition
 * `2026-05-06`) fixes (F7, D34, D42).
 *
 * @remarks
 * The six kinds are the six fixes the editions reference lists for `2026-05-06`, in its order
 * (wiki 03 editions, retrieved 2026-11-01). Each has one row in `normalizerDifferences`.
 */
export enum NormalizerDifferenceKind {
  /** V1 sometimes changed the meaning of the spec, giving incorrect SDK types. */
  changedMeaning = 'changedMeaning',
  /** V1 applied its simplifications (an `anyOf` of `const`s as an enum) inconsistently. */
  inconsistentSimplification = 'inconsistentSimplification',
  /** V1 inlined a referenced schema at each use, so one schema became several types. */
  duplicatedInlinedTypes = 'duplicatedInlinedTypes',
  /** V1 dropped entries of complex intersections (`allOf`). */
  droppedIntersectionMembers = 'droppedIntersectionMembers',
  /** V1 sometimes lost the spec location of a diagnostic. */
  orphanedDiagnosticLocations = 'orphanedDiagnosticLocations',
  /** V1 let generic metadata (a referenced schema's) win over specific metadata (the site's). */
  genericMetadataWins = 'genericMetadataWins',
}
