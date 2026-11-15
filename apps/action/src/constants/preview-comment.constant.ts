import { codegenBranchPrefix } from '@stainlex/repo';

/**
 * The version of `preview-comment.json`'s schema. Bumped only on a breaking change, as the CLI's
 * result schema is.
 */
export const previewCommentSchemaVersion = 1;

/**
 * The inputs preview mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1). `commit_message`, `make_comment` and `github_token` belong to
 * the comment and merge steps (588, 590), not to the preview build.
 */
export const previewModeInputs: readonly string[] = [
  'config_path',
  'oas_path',
  'base_revision',
  'base_branch',
  'output_dir',
  'multiple_commit_messages',
];

/**
 * The marker that names the preview's one comment on a pull or merge request, so every run updates
 * it in place (`IReviewRequestHost.upsertComment`). The comment renderer (588) reuses it.
 */
export const previewCommentMarker = 'stainlex:preview-comment';

/** The comment document, written into the preview's output directory (F40, M6 design §3.2.9). */
export const previewCommentFileName = 'preview-comment.json';

/** F41's result, written beside the comment byte for byte as `stainlex diff --breaking --format json` prints it. */
export const diffResultFileName = 'diff-result.json';

/** Where the head's generated SDKs are kept under the preview's output directory, one per target. */
export const previewSdkDirectoryName = 'sdk';

/** Where packed artefacts go under the preview's output directory, one directory per target. */
export const previewArtefactsDirectoryName = 'artefacts';

/**
 * The preview's output directory under the workspace when `output_dir` is unset. A stainlex choice:
 * the upstream action documents no default for `output_dir`.
 */
export const defaultPreviewDirectoryName = 'stainlex-preview';

/** The Go preview branch's prefix: F37's `codegen/` layer, then `preview/` (F40). */
export const previewBranchPrefix = `${codegenBranchPrefix}preview/`;
