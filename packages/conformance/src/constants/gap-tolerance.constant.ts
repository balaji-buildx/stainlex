/**
 * How far below a gap band's lower edge a measured gap may fall, in milliseconds (D68).
 *
 * @remarks
 * A `backoff` gap must fall in `[backoffJitterFloor·baseMs − gapToleranceBelowMs, baseMs +
 * gapToleranceAboveMs]`, and a `directed` gap in `[baseMs − gapToleranceBelowMs, baseMs +
 * gapToleranceAboveMs]`. Gaps are measured from the server's monotonic stamps, never slept against.
 */
export const gapToleranceBelowMs = 25;

/** How far above `baseMs` a measured gap may fall, in milliseconds: scheduling and I/O slack (D68). */
export const gapToleranceAboveMs = 250;

/** The lowest fraction of `baseMs` a jittered backoff may wait (D68). */
export const backoffJitterFloor = 0.75;
