/**
 * Runbook section D, step 13: the part no git read can verify with a user token. GitHub's
 * installation endpoint needs the App's own credentials, so adopt prints it as a manual step and
 * never claims it done. The wording is the runbook's own, with its
 * hosted-bot clause left out so the bot's name stays in the hosted-identifiers constants.
 *
 * @see wiki/04-migration/runbook.md, section D, step 13
 */
export const appAccessManualStep =
  "Manual, not verified (runbook D, step 13): remove the Stainless GitHub App's access to each SDK repo. Verify: the org's installed apps no longer grant Stainless access to these repos.";
