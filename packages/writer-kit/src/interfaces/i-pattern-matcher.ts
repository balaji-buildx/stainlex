/**
 * What one escape or one member of a character class matches, as `PatternCharacterService` reads it.
 */
export interface IPatternMatcher {
  /** The character a value writes for it, or `null` when no printable ASCII character matches. */
  first: string | null;
  /** Whether a code point is matched. */
  test: (codePoint: number) => boolean;
  /** Whether it is one character, which can start a range such as `a-z`. */
  isSingleCharacter: boolean;
}
