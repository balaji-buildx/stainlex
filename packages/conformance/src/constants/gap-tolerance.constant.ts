/**
 * How far below a gap band's lower edge a measured gap may fall, in milliseconds (D68).
 *
 * @remarks
 * A `backoff` gap must fall in `[backoffJitterFloor·baseMs − gapToleranceBelowMs, baseMs +
 * gapToleranceAboveMs]`, and a `directed` gap in `[baseMs − gapToleranceBelowMs, baseMs +
 * gapToleranceAboveMs]`. Gaps are measured from the server's monotonic stamps, never slept against:
 * from its answer to the earlier request to the later request's arrival stamp. A gap passes only
 * inside this exact band.
 */
export const gapToleranceBelowMs = 25;

/** How far above `baseMs` a measured gap may fall, in milliseconds: scheduling and I/O slack (D68). */
export const gapToleranceAboveMs = 250;

/**
 * How long the runner waits for the server's chunked responses and WebSockets to close after the
 * driver has exited, in milliseconds (D68).
 *
 * @remarks
 * The driver's exit closes its sockets, so a response normally settles within a few milliseconds. The
 * band only bounds a scenario whose client never closes. Hitting it is a failure, never a pass.
 */
export const responseSettleTimeoutMs = 5000;

/** The lowest fraction of `baseMs` a jittered backoff may wait (D68). */
export const backoffJitterFloor = 0.75;

/**
 * How many times a scenario is re-run when a gap fails its band in a way an event-loop stall may
 * explain (`RequestLogComparisonService.isStallInconclusive`).
 *
 * @remarks
 * The runner's loop, which hosts every scripted server, can be blocked by a driver spawn (consistent
 * with the stalls measured beside each `uv_spawn`) or a `spawnSync('taskkill')`, so a retry that
 * arrives meanwhile is stamped late. Such a gap is never passed: the scenario is run again, and only an
 * attempt measured inside the exact band passes. When every attempt is stall-affected, the scenario
 * fails as inconclusive. Stainlex's own test rule, not Stainless behaviour.
 */
export const stallRerunLimit = 2;
