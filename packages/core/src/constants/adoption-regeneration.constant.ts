/**
 * The code `stainlex adopt` raises when step 3 writes no T1 although the inputs were confirmed: the
 * build wrote no target, or none that the T1 rule picks for this repository (stainlex's own code,
 * UNCONFIRMED; task 641 fix round 1, controller ruling G1). An Error, so the run exits 1 instead of
 * reporting a success that adopted nothing.
 */
export const noRegeneratedTreeCode = 'Adoption/NoRegeneratedTree';

/** The fix the finding names. */
export const noRegeneratedTreeFix =
  "Run stainlex build for the build's findings, and check that the target whose production_repo names this repository is enabled and shipped.";
