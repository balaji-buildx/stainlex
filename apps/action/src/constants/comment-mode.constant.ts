/**
 * The inputs comment mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1). `output_dir` is the directory the comment document was
 * downloaded into, and `github_token` posts the comment.
 */
export const commentModeInputs: readonly string[] = ['output_dir', 'github_token'];

/**
 * `output_dir`'s description in the `comment` sub-action's generated metadata, which replaces the
 * shared one ("Where build outputs are written."): comment mode builds nothing and only reads the
 * document from this directory.
 */
export const commentOutputDirectoryDescription =
  'The directory the preview comment document was downloaded into.';

/** The event a preview run must have been started by for its comment to be posted. */
export const previewTriggerEvent = 'pull_request';
