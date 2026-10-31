/**
 * The catalogued extensions whose effect stainlex honours today, by name.
 *
 * @remarks
 * Each honouring task adds its extensions as it makes them take effect. A catalogued extension at a
 * valid placement that is missing here is `Config/NotYetHonoured` (P1), so none is silently ignored.
 * Task 15 (F7) reads the union variant name, the enum member extensions, `x-stainless-const` and
 * `x-stainless-any` into the SDK model.
 */
export const honouredExtensions: readonly string[] = [
  'x-stainless-any',
  'x-stainless-variantName',
  'x-stainless-renameMap',
  'x-stainless-const',
  'x-stainless-enum-deprecations',
  'x-enum-descriptions',
];
