import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a call names a review request the host does not hold.
 *
 * @remarks
 * Exit `1` because the id came from an earlier `openReviewRequest` in the same run: asking for one
 * the host lost is a failed step, not invalid usage.
 */
export class ReviewRequestNotFoundException extends DomainException {
  readonly code = 'reviewRequestNotFound';

  readonly exitCode = 1;

  /**
   * @param id - the identifier no request answers to.
   */
  constructor(readonly id: string) {
    super(`The git host holds no review request '${id}'.`, []);
  }
}
