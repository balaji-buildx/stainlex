/** The only address the scripted server binds; the harness never leaves localhost (P8, D70). */
export const scriptedServerHost = '127.0.0.1';

/**
 * The status the scripted server answers a request it has no scripted response for.
 *
 * @remarks
 * Outside the registered range, so it cannot collide with a status a scenario scripts.
 */
export const unmatchedRequestStatus = 599;

/** The JSON body sent with {@link unmatchedRequestStatus} (unconfirmed name). */
export const unmatchedRequestBody = { error: 'unmatched' } as const;

/**
 * How often each scripted server notes that its event loop is turning, in milliseconds.
 *
 * @remarks
 * A request head is stamped only when the loop runs, so a loop that is blocked or starved of CPU
 * stamps it late. The turn before the stamping one bounds how early the head can have arrived
 * (`IRecordedRequest.earliestReceivedAtMs`); on an idle loop that bound is within a tick or two of
 * the stamp. It only detects a stall, for a re-run (`stallRerunLimit`); it never widens a band.
 * Stainlex's own measurement rule, not Stainless behaviour.
 */
export const loopTurnTickMs = 10;
