/**
 * A lower-case letter or digit followed by a capital: a camelCase word boundary.
 *
 * @remarks
 * A property name splits only here, so a capital run stays one word. A union variant's title splits
 * capital runs as well (`ModelNamingService`'s `humpPattern`); the two differ on purpose.
 */
const camelBoundaryPattern = /([a-z0-9])([A-Z])/g;

/** Splits a property name into words. */
const wordSeparatorPattern = /[^A-Za-z0-9]+/;

/**
 * Writes a property name as lower-case snake_case words, the name a target that cases properties
 * gives it, so two properties that collide there can be told apart (`Schema/PropertyNameCollision`).
 *
 * @param wireName - the property's name as the spec writes it.
 * @returns the snake_case name: `fooBar` and `foo-bar` are both `foo_bar`.
 */
export const toPropertySnakeName = (wireName: string): string =>
  wireName
    .replace(camelBoundaryPattern, '$1_$2')
    .split(wordSeparatorPattern)
    .filter((word) => word !== '')
    .map((word) => word.toLowerCase())
    .join('_');
