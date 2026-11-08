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
