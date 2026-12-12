/**
 * Key, header and variable names that hold a secret (design §11, ruled 2026-12-10). Narrowed 2026-12-12 against real
 * Runscope exports: `key` counts only after a credential word (`apiKey`, `X-API-Key`, `access_key`), so a JIRA
 * `propertyKey` or `fieldKey` is not a secret, and `auth` does not count in `author` or `authority`.
 */
export const secretNamePattern =
  /auth(?!or(?!iz))|token|secret|password|cookie|session|signature|(?:api|access|private|client|app|consumer|subscription|signing|encryption|master|license)[-_ ]?key/i;

/**
 * The shape a secret judged by entropy alone has (2026-12-12): one run of URL-safe or base64 characters with at least
 * one digit and one letter. A camel-case word, a URL or a piece of text is long and varied, but not a credential.
 */
export const secretTokenShapePattern = /^(?=.*\d)(?=.*[A-Za-z])[\w+/=.~-]+$/;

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
