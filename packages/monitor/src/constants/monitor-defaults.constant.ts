/** A step's timeout when neither the step nor its check sets one (appendix A.1). */
export const defaultStepTimeoutMs = 30_000;

/** The longest `expected` or `actual` text an assertion result carries (appendix A.4). */
export const maxTextLength = 200;

/** The longest a check may run, over every attempt, before it fails as `checkTimeout` (design §5 step 5). */
export const checkTimeLimitMs = 600_000;

/** The wait between two attempts of a check (design §5 step 5). */
export const retryDelayMs = 1_000;

/** The most checks a run executes at once (design §5 step 5). */
export const maxConcurrentChecks = 4;

/** The description of a `matchesSchema` assertion result: what the schema assertion records and the Slack card counts (appendix A.6). */
export const matchesSchemaDescription = 'matchesSchema';
