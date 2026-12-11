/** The `user-agent` every check request carries unless the environment or the step sets one: this, `/`, the CLI version. */
export const monitorUserAgentPrefix = 'stainlex-monitor';

/** The default header naming the check a request belongs to (lower case, as the builders send it). */
export const monitorCheckHeader = 'x-stainlex-monitor-check';

/** The default header carrying the 1-based index of the step a request belongs to. */
export const monitorStepHeader = 'x-stainlex-monitor-step';

/** The default header carrying the attempt number, 1 for the first. */
export const monitorAttemptHeader = 'x-stainlex-monitor-attempt';
