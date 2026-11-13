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
