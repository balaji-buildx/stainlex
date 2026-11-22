import type { IReleaseHost, IReviewRequestHost } from '@stainlex/repo';

/** A forge that holds both the release PR and the release, as the GitHub adapter does. */
export interface IReleaseForgeHost extends IReviewRequestHost, IReleaseHost {}
