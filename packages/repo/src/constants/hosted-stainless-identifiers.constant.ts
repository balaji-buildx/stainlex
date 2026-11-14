/**
 * The stats file another generator (Castiron) writes in place of `.stats.yml`. Seen on openai-python
 * (repo adoption §1, inspected 2026-10-28). Detect-only: adoption refuses a repo that has it and
 * never reads or writes the name anywhere else.
 */
export const foreignGeneratorStatsFile = '.castiron.stats.yml';

/**
 * The branch prefixes another generator (Castiron) works in: `castiron/*` and `codegen/castiron/*`
 * (repo adoption §1, openai-python, inspected 2026-10-28). Detect-only, like
 * {@link foreignGeneratorStatsFile}.
 */
export const foreignGeneratorBranchPrefixes: readonly string[] = ['castiron/', 'codegen/castiron/'];

/**
 * The author name of the hosted generator's GitHub bot, which commits to `generated` and to the
 * branches it opens (repo adoption §2, precondition 1; runbook step 13). Detect-only: adoption
 * reads it to see whether the bot is still writing after the freeze, and never writes it. The one
 * place this name is spelled.
 */
export const hostedStainlessBotName = 'stainless-app[bot]';

/**
 * Every identifier that means the hosted Stainless service, lower-cased, matched case-insensitively:
 * the staging organisation `stainless-sdks`, the preview-package host `pkg.stainless.com`, the
 * `STAINLESS_API_KEY` secret and the GitHub bot (P8; publishing handover; F46 acceptance 5).
 * Detect-only: adopt reads it to find these names in a repository's custom code, never to write
 * them. The list is the one `tools/check-no-hosted-stainless.mjs` scans for, so the adopt scan and
 * the acceptance 5 check agree.
 */
export const hostedStainlessIdentifiers: readonly string[] = [
  'stainless-sdks',
  'pkg.stainless.com',
  'stainless_api_key',
  hostedStainlessBotName,
];
