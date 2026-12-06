/**
 * A fixture's own version of one shared synthetic spec patch (user decision 2026-12-06, M7 close
 * triage B-6 (a)): the regeneration whose shared patch the fixture's writer refuses by rule takes a
 * comparable change of the same kind, in a shape a pin of that language shows. The shared set and its
 * order are unchanged; only the named file is read from elsewhere.
 */
export interface ISpecPatchVariant {
  /** The shared patch file it replaces, by name (for example `07-add-optional-header.yml`). */
  replacedFile: string;
  /** The variant patch file, relative to the shared patch directory. */
  variantFile: string;
  /** Why the fixture cannot take the shared patch, and who owns that refusal. */
  reason: string;
}
