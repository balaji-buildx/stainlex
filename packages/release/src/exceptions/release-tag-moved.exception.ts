import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the remote already holds a release's tag at a commit other than the release commit.
 *
 * @remarks
 * Exit `1`: a repository state the user resolves. Stainlex never moves a tag (P5), so nothing was
 * pushed and no release was created.
 */
export class ReleaseTagMovedException extends DomainException {
  readonly code = 'releaseTagMoved';

  readonly exitCode = 1;

  /**
   * @param tag - the tag.
   * @param taggedCommit - the commit the remote's tag points at.
   * @param releaseCommit - the release commit the tag should point at.
   */
  constructor(
    readonly tag: string,
    readonly taggedCommit: string,
    readonly releaseCommit: string,
  ) {
    super(
      `The tag '${tag}' already points at ${taggedCommit}, not at the release commit ` +
        `${releaseCommit}. Stainlex never moves a tag: delete or correct it yourself, then run again.`,
    );
  }
}
