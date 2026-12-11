/** A secret value shorter than this is never redacted: a short value would blank out ordinary text (appendix §J). */
export const redactionMinLength = 4;

/** Header names (lower case) whose values are always shown as `[redacted]`, whatever the environment holds. */
export const alwaysRedactedHeaders: readonly string[] = ['authorization', 'cookie', 'set-cookie'];

/** What replaces a header value that is always redacted. */
export const redactedHeaderPlaceholder = '[redacted]';
