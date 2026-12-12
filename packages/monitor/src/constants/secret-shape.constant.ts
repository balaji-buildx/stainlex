/**
 * Key, header and variable names that hold a secret whatever their value (design §11, ruled 2026-12-10): the base
 * words, and `key` after a credential word (`apiKey`, `X-API-Key`, `access_key`, `secretKey`).
 */
export const secretNamePattern =
  /auth|token|secret|password|cookie|session|signature|(?:api|access|private|client|app|consumer|subscription|signing|encryption|master|license)[-_ ]?key/i;

/** Any other name with `key` in it (`merchantKey`, `x-functions-key`, `propertyKey`), secret by its value (`keyedSecretValuePattern`). */
export const keyNamePattern = /key/i;

/**
 * The value a `keyNamePattern` name holds when it is a secret (fix round 3, 2026-12-12): a token of 12 or more
 * characters with no whitespace and at least one digit, so `merchantKey: a1b2…` is moved and a JIRA
 * `propertyKey: comment-prop` is not.
 */
export const keyedSecretValuePattern = /^(?=.*\d)\S{12,}$/;

/**
 * Long values the entropy test never judges a secret (fix round 3, 2026-12-12): a URL, whose secret parts the URL
 * walk judges one by one; a camel-case word such as a path segment `moveScreenFieldByNeighbours`; and a whole
 * Runscope template function call such as `{{random_int(1,20)}}`.
 */
export const nonSecretLongValuePattern =
  /^[a-z][a-z0-9+.-]*:\/\/|^[a-z]+(?:[A-Z][a-z]+)+$|^\{\{\s*[A-Za-z_]\w*\([^{}]*\)\s*\}\}$/;

/** A `Bearer` or `Basic` credential. */
export const credentialShapePattern = /^(?:Bearer|Basic)\s+\S+$/i;

/** A JWT: three base64url segments, the first starting `eyJ`. */
export const jwtShapePattern = /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/;

/** A prefixed API token such as `sk_live_…`, a GitHub token or a Slack token. */
export const prefixedTokenShapePattern =
  /^(?:[a-z]{2,6}_(?:live|test)_|gh[pousr]_|xox[abprs]-)[\w-]+$/;

/** A string at least this long is checked for entropy. */
export const minSecretLength = 20;

/** Shannon entropy, in bits per character, at which a long string is taken as a secret. */
export const minSecretEntropyBits = 4;

/**
 * Well-known header names whose values are never judged a secret by entropy alone (final review, controller ruling
 * 2026-12-11): a media type such as `application/x-www-form-urlencoded` is long and varied but public. Such a value
 * is still a secret when it has a credential shape (Bearer, Basic, a JWT, a prefixed token). Lower case.
 */
export const entropyExemptHeaderNames: ReadonlySet<string> = new Set([
  'content-type',
  'accept',
  'accept-encoding',
  'content-encoding',
  'content-language',
  'cache-control',
  'user-agent',
  'host',
]);
