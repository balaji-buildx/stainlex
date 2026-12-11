/** Least gap between two posts to one webhook, in milliseconds: about one per second per channel (design §6). */
export const slackPostSpacingMs = 1100;

/** How long to wait after a `429` that carried no `Retry-After`, in milliseconds (design §6; UNCONFIRMED whether Slack sends it). */
export const slackDefaultRetryAfterMs = 30_000;

/** How many times a `429` is retried before the delivery is marked failed (design §6). */
export const slackMaxRetries = 2;

/** The status Slack answers with when a webhook is posted to too fast. */
export const slackTooManyRequestsStatus = 429;

/** How long one POST to a webhook may take, in milliseconds. */
export const slackPostTimeoutMs = 10_000;

/** The one form a webhook reference takes: exactly one `{{env.NAME}}`; group 1 is the variable name. */
export const slackWebhookReferencePattern = /^\{\{env\.([A-Za-z_][A-Za-z0-9_]*)\}\}$/;
