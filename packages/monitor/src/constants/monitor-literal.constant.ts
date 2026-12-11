/**
 * The user info of an absolute URL, `scheme://user:password@`: group 1 is the scheme with `://`, group 2 the user
 * and group 3 the password, absent when there is no `:`.
 */
export const urlUserInfoPattern = /^([a-z][a-z0-9+.-]*:\/\/)([^:/@?#]*)(?::([^@/?#]*))?@/i;

/** A string literal in script source, single or double quoted: group 1 or group 2 is its text as written. */
export const scriptLiteralPattern = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;
