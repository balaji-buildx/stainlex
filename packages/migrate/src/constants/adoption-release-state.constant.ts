/** The code `adopt`'s release-state step raises for an old open release PR (repo adoption §5 and §7). */
export const staleReleasePrCode = 'Adoption/StaleReleasePr';

/**
 * How many days an open release PR may stand before adoption warns (repo adoption §5: "open for more
 * than 60 days"). Stainless paused codegen at that age; stainlex does not pause, it warns.
 */
export const staleReleasePrDays = 60;

/** Milliseconds in a day, for the age of a release PR. */
export const millisecondsPerDay = 86_400_000;

/**
 * The fix `Adoption/StaleReleasePr` carries: the two actions repo adoption §5's open-PR table gives
 * for an open release PR with unreleased changes.
 */
export const staleReleasePrFix =
  'Merge and publish the release PR through the existing pipeline before freezing Stainless, or close it: stainlex reopens an equivalent release PR from next with the same commits and version.';
