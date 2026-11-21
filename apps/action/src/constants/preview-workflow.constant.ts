// No runtime import: `tools/generate-action-metadata.mjs` loads this file with Node's type stripping
// before anything is built, so only an erasable `import type` may appear here.

/**
 * The unprivileged preview workflow's `name:`, which the comment workflow's `workflow_run` trigger
 * names, so the two are tied by this one constant (F40 "Safety", M6 task 589).
 */
export const previewWorkflowName = 'stainlex preview';

/** The privileged comment workflow's `name:`. */
export const previewCommentWorkflowName = 'stainlex preview comment';

/** Where, under `dist/`, the generator writes the preview workflow. */
export const previewWorkflowPath = 'workflows/stainlex-preview.yml';

/** Where, under `dist/`, the generator writes the comment workflow. */
export const previewCommentWorkflowPath = 'workflows/stainlex-preview-comment.yml';

/**
 * The CI artefact that carries `preview-comment.json` alone, so the privileged job downloads one
 * small file and nothing a fork's build packed.
 */
export const previewCommentArtefactName = 'stainlex-preview-comment';

/** The CI artefact that carries the packed SDKs people install from. */
export const previewPackagesArtefactName = 'stainlex-preview-packages';
