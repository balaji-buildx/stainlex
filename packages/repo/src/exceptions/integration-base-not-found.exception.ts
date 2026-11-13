import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the integrated branch's first-parent chain holds no `Stainlex-Generated-Commit`
 * trailer and the integrated and generated branches share no history, so there is no base to start
 * the queue from (ON-37).
 *
 * @remarks
 * A stainlex choice (ON-37, UNCONFIRMED against Stainless): with no trailer the base is the two
 * branches' merge base, and only unrelated histories are refused, since replaying the whole
 * `generated` history would be a guess. The message names `stainlex adopt` (F46), the way an
 * existing repository joins (ON-42). Exit `1` because it is a repository state the user can act
 * on, not invalid usage.
 */
export class IntegrationBaseNotFoundException extends DomainException {
  readonly code = 'integrationBaseNotFound';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the SDK repository.
   * @param integratedBranch - the branch whose first-parent chain was searched.
   * @param generatedBranch - the branch whose commits would be queued.
   */
  constructor(
    readonly repositoryPath: string,
    readonly integratedBranch: string,
    readonly generatedBranch: string,
  ) {
    super(
      `No commit on the first-parent chain of '${integratedBranch}' in ${repositoryPath} names a ` +
        `generated commit, and it shares no history with '${generatedBranch}', so the generated ` +
        'commits it still needs cannot be told apart. To bring an existing repository under ' +
        "stainlex, run 'stainlex adopt' (F46), which writes the first generated commit (ON-42).",
      [repositoryPath],
    );
  }
}
