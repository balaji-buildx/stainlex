import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the comment mode refuses to post the preview comment: the downloaded document is
 * missing, larger than `previewDocumentMaxBytes`, not JSON, outside `previewCommentSchema`, or about
 * another branch than the run built; the run was not started by a pull request; or no open pull
 * request matches the run's head commit.
 *
 * @remarks
 * Exit `1`: the run ran and failed. The document comes from a build of the pull request's own code,
 * which may be a fork's, so the privileged job posts nothing it cannot trust (F40 "Safety"), and the
 * refusal is raised before any request reaches the forge.
 */
export class PreviewCommentRefusedException extends DomainException {
  readonly code = 'previewCommentRefused';

  readonly exitCode = 1;

  /**
   * @param reason - why nothing was posted.
   */
  constructor(readonly reason: string) {
    super(`The preview comment was not posted: ${reason}.`);
  }
}
