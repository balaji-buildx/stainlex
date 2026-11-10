/** A lower-case letter or digit followed by a capital: a camelCase word boundary. */
const camelBoundaryPattern = /([a-z0-9])([A-Z])/g;

/** Anything that is not a letter or digit separates two words. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/**
 * Writes a path segment, tag or operation id as lower-case snake_case words, the form `init` gives
 * every resource and method name (M7 design, section 3.1, rules table).
 *
 * @param name - the name as the spec writes it.
 * @returns the snake_case name: `ssh-keys`, `sshKeys` and `Ssh Keys` are all `ssh_keys`; empty when
 *   the name holds no letter or digit.
 */
export const toSnakeCase = (name: string): string =>
  name
    .replace(camelBoundaryPattern, '$1_$2')
    .split(wordSeparatorPattern)
    .filter((word) => word !== '')
    .map((word) => word.toLowerCase())
    .join('_');
