import type { IReleaseHost } from './release-host.port.js';
import type { IReviewRequestHost } from './review-request-host.port.js';

/**
 * A git forge as the repo workflow sees it: review requests with their one marked comment, and
 * releases with their assets. Phase 2 has GitHub and the local host; GitLab follows in phase 3.
 */
export interface IGitHost extends IReviewRequestHost, IReleaseHost {}
