/**
 * The inputs comment mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1). `output_dir` is the directory the comment document was
 * downloaded into, and `github_token` posts the comment.
 */
export const commentModeInputs: readonly string[] = ['output_dir', 'github_token'];

/** The event a preview run must have been started by for its comment to be posted. */
export const previewTriggerEvent = 'pull_request';
