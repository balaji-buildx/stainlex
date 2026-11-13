/** The leading characters of a commit or content hash that name it in an adopt message or trace line. */
export const shortHashLength = 12;

/** The stats file of a Stainless repo (repo adoption §1). */
export const statsFileName = '.stats.yml';

/** The release-please config file (repo adoption §1). */
export const releasePleaseConfigPath = 'release-please-config.json';

/** The prefix of release PR branches; detection matches the prefix only (repo adoption §1, lithic-node). */
export const releaseBranchPrefix = 'release-please--branches--';

/** The working-branch prefixes Stainless uses (repo adoption §1). */
export const workingBranchPrefixes: readonly string[] = ['codegen/', 'integrated/'];

/** The two merge-conflict branches Stainless uses (repo adoption §1). */
export const mergeConflictBranches: readonly string[] = [
  'generated--merge-conflict',
  'integrated--merge-conflict',
];

/** Where Stainless's helper scripts live (repo adoption §1). */
export const scriptsDirectory = 'scripts';

/** Where workflows live (repo adoption §1). */
export const workflowsDirectory = '.github/workflows';

/**
 * The prefix of the customer-written sync workflows of a partly migrated repo (lithic-node's
 * `stlc-promote.yml`, `stlc-resolve-conflict.yml` and `stlc-sync.yml`, raw 08 §8). Observed on one
 * repo, so using it to pick `partlyMigrated` is UNCONFIRMED. The customer-owned release bot is only
 * visible through the GitHub API, so it is not detected.
 */
export const stlcWorkflowPrefix = 'stlc-';

/**
 * The file of the stlc workspace layout (`scaleapi/scale-agentex` keeps `stainless/workspace.json`,
 * reference SDKs v1 §4). Using it to pick `stlc` is UNCONFIRMED: a one-line `.stats.yml` alone is
 * also what plain repos have.
 */
export const stlcWorkspaceFile = 'stainless/workspace.json';

/** The report line for the stlc variant: its snapshots cross-check C0 and decide nothing (M7 design §3.3 step 0). */
export const stlcCrossCheckLine =
  'stlc workspace: its custom-code snapshots only cross-check C0; their meaning is UNCONFIRMED.';
