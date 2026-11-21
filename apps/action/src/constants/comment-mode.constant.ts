/**
 * The inputs comment mode uses beyond `sharedModeInputs`; every other honoured input that is set
 * raises `Action/InputNotUsed` (P1). `output_dir` is the directory the comment document was
 * downloaded into, `github_token` posts the comment, and `preview_comment_author` names the login
 * that token comments as.
 */
export const commentModeInputs: readonly string[] = [
  'output_dir',
  'github_token',
  'preview_comment_author',
];

/**
 * `output_dir`'s description in the `comment` sub-action's generated metadata, which replaces the
 * shared one ("Where build outputs are written."): comment mode builds nothing and only reads the
 * document from this directory.
 */
export const commentOutputDirectoryDescription =
  'The directory the preview comment document was downloaded into.';

/**
 * The login the preview comment is written as when `preview_comment_author` is unset: the account
 * the generated workflows' `secrets.GITHUB_TOKEN` acts as. Comment mode only updates, and push mode
 * only trusts, a marked comment this login wrote, so a person's comment that carries the marker is
 * never taken for it. The generated comment and push workflows both pass it as
 * `preview_comment_author`, so the two can only be changed together.
 *
 * @remarks
 * UNCONFIRMED (not in the pinned REST description): that `GITHUB_TOKEN` comments as this login; that
 * no user can register a `[bot]` login; and that an installation token such as `GITHUB_TOKEN`
 * cannot read its own login from `GET /user`, which is why the login is an input and never
 * inferred from the token. A workflow that passes another token as `github_token` comments as that
 * token's account, so it sets `preview_comment_author` to that login in both workflows.
 */
export const previewCommentAuthor = 'github-actions[bot]';

/** The event a preview run must have been started by for its comment to be posted. */
export const previewTriggerEvent = 'pull_request';
