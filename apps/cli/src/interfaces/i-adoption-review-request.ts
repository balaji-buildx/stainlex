import type { IAdoptOutcome } from '@stainlex/core';

/** A PR `adopt --push` or `--rollback` found, opened or closed, or `null` when there is none. */
export type IAdoptionReviewRequest = NonNullable<IAdoptOutcome['push']>['reviewRequest'];
