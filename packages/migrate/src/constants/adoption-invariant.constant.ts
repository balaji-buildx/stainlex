/**
 * The Fatal raised when the adoption invariant does not hold (repo adoption §4 step 6, §7; M7
 * design appendix §D): it is stainlex's own code, registered in the diagnostics catalogue.
 */
export const customCodeChangedCode = 'Adoption/CustomCodeChanged';

/**
 * What every `Adoption/CustomCodeChanged` tells the user to do. Nothing was pushed, so deleting the
 * scratch clone is the whole rollback (M7 design appendix §C, the row before `--push`).
 */
export const customCodeChangedFix =
  'Nothing was pushed. Delete the scratch clone to roll back (M7 design appendix §C, before ' +
  '--push), and report the paths named here as a stainlex issue: adoption must carry custom ' +
  'code over unchanged.';
