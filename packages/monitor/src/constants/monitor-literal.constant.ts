/**
 * The user info of an absolute URL, `scheme://user:password@`: group 1 is the scheme with `://`, group 2 the user
 * and group 3 the password, absent when there is no `:`.
 */
export const urlUserInfoPattern = /^([a-z][a-z0-9+.-]*:\/\/)([^:/@?#]*)(?::([^@/?#]*))?@/i;

/** The scheme and authority of an absolute URL, `scheme://user:password@host:port`, up to the path. */
export const urlAuthorityPattern = /^[a-z][a-z0-9+.-]*:\/\/[^/]*/i;

/**
 * A string literal in script source: group 1 is the text of a single-quoted one, group 2 of a double-quoted one and
 * group 3 of a backtick template literal, `${…}` parts included.
 */
export const scriptLiteralPattern =
  /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;

/**
 * A `${…}` part of a template literal's text, captured, so splitting the text on it gives the literal chunks at the
 * even indexes and the parts at the odd ones.
 */
export const scriptInterpolationPattern = /(\$\{[^}]*\})/;
