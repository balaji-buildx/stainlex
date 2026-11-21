import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the merge mode needs the computed commit message but the merge commit's first parent,
 * the base it is diffed from, is not in the checkout: a shallow clone, which is what
 * `actions/checkout` makes by default.
 *
 * @remarks
 * Exit `2`, invalid usage: nothing was committed, and the same run works once the workflow fetches
 * the parent.
 */
export class MergeBaseMissingException extends DomainException {
  readonly code = 'mergeBaseMissing';

  readonly exitCode = 2;

  /**
   * @param revision - the first parent as the diff named it, `<merge commit>^1`.
   */
  constructor(readonly revision: string) {
    super(
      `The merge mode needs the merge commit's first parent ${revision} to compute a commit message, ` +
        'and the checkout does not have it. Set `fetch-depth: 2` on the checkout step.',
    );
  }
}
