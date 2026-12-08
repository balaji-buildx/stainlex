import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the remote refuses the spec push because the sync branch moved after this run read it
 * (`Repo/SpecBranchMoved`, F40 "Spec polling").
 *
 * @remarks
 * Stainlex-own. Exit `1`: another writer, or an overlapping run, pushed first. Nothing was forced
 * (P5), so the other writer's commits stand and the next scheduled run starts from them.
 */
export class SpecBranchMovedException extends DomainException {
  readonly code = 'specBranchMoved';

  readonly exitCode = 1;

  /**
   * @param repositoryPath - the repository that pushed.
   * @param remote - the remote that refused the push.
   * @param branch - the sync branch that moved.
   */
  constructor(
    readonly repositoryPath: string,
    readonly remote: string,
    readonly branch: string,
  ) {
    super(
      `'${branch}' on ${remote} moved after this run read it, so the push was refused and nothing ` +
        'was forced. The next run starts from the branch as it now stands.',
      [repositoryPath],
    );
  }
}
