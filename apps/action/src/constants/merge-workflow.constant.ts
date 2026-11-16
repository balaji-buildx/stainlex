// No runtime import: `tools/generate-action-metadata.mjs` loads this file with Node's type stripping
// before anything is built, so only an erasable `import type` may appear here.

/**
 * The generated merge workflow's `name:` (F40 "Merge", M6 task 589). It runs the `merge` sub-action
 * on a merged pull request, which owns that merge: no generated workflow runs `build` on the push of
 * the merge commit, so `build` can never commit first and turn merge's edited message into a no-op.
 */
export const mergeWorkflowName = 'stainlex merge';

/** Where, under `dist/`, the generator writes the merge workflow. */
export const mergeWorkflowPath = 'workflows/stainlex-merge.yml';
