// No runtime import: `tools/generate-action-metadata.mjs` loads this file with Node's type stripping
// before anything is built, so only an erasable `import type` may appear here.

/**
 * The generated push workflow's `name:` (F40 "Merge", M6 task 589). It runs the `push` sub-action on
 * every push to the base branch, which runs `merge` for a merged, previewed pull request and `build`
 * otherwise, so a push has exactly one owning workflow and `build` can never commit first and turn
 * merge's edited message into a no-op.
 */
export const pushWorkflowName = 'stainlex push';

/** Where, under `dist/`, the generator writes the push workflow. */
export const pushWorkflowPath = 'workflows/stainlex-push.yml';
