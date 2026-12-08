import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a remote-tracking ref cannot be brought up to the remote fast-forward only, because
 * the remote's branch was rewound or replaced (a force-push) since the clone last fetched it
 * (ON-45).
 *
 * @remarks
 * Stainlex-own, UNCONFIRMED against Stainless. Exit `1`: a repository state the user resolves with
 * a plain `git fetch`, whose default refspec accepts the rewound branch. Stainlex never forces a
 * ref itself, so nothing has moved, been pushed or been deleted when it is raised.
 */
export class RemoteBranchRewoundException extends DomainException {
  readonly code = 'remoteBranchRewound';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param remote - the remote's name.
   * @param branch - the branch the remote rewound, by name.
   */
  constructor(
    readonly repositoryPath: string,
    readonly remote: string,
    readonly branch: string,
  ) {
    super(
      `'${branch}' on ${remote} was force-pushed: it no longer contains the commit ` +
        `${repositoryPath} last fetched for it, and stainlex only fast-forwards. Run 'git fetch ` +
        `${remote}' to accept ${remote}'s branch, check that it is the one you expect, and build ` +
        'again.',
      [repositoryPath],
    );
  }
}
