import type { IPatternCursor } from '../interfaces/i-pattern-cursor.js';
import type { IPatternMatcher } from '../interfaces/i-pattern-matcher.js';

const firstPrintable = 0x20;
const lastPrintable = 0x7e;
const maxCodePoint = 0x10ffff;

/** The characters an escape such as `\n` stands for. */
const controlEscapes: ReadonlyMap<string, string> = new Map([
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
  ['f', '\f'],
  ['v', '\v'],
  ['0', '\0'],
]);

/** What `\d`, `\w` and `\s` match; their upper-case forms match everything else. */
const classEscapes: ReadonlyMap<string, (codePoint: number) => boolean> = new Map([
  ['d', (code: number): boolean => code >= 0x30 && code <= 0x39],
  ['w', (code: number): boolean => /\w/u.test(String.fromCodePoint(code))],
  ['s', (code: number): boolean => /\s/u.test(String.fromCodePoint(code))],
]);

/**
 * Reads the escapes and character classes of a regular expression for `PatternValueService`, each
 * as the one character a value writes for it.
 *
 * @remarks
 * Every method is pure apart from advancing the cursor it is given. A construct it cannot write a
 * value for clears `IPatternCursor.isSupported`.
 */
export class PatternCharacterService {
  /**
   * Reads an escape outside a character class.
   *
   * @param cursor - at the backslash; left after the escape.
   * @returns the text the escape writes: nothing for a word boundary, and nothing for a
   *   back-reference or a Unicode property, which clear `isSupported`.
   */
  readEscape(cursor: IPatternCursor): string {
    const letter = cursor.source[cursor.index + 1];
    if (letter === 'b' || letter === 'B') {
      cursor.index += 2;
      return '';
    }
    const character = this.readEscapeMatcher(cursor)?.first ?? null;
    if (character === null) {
      cursor.isSupported = false;
    }
    return character ?? '';
  }

  /**
   * Reads a character class as its first member (`[a-z]` is `a`) or, for a negated class, the first
   * printable ASCII character outside it.
   *
   * @param cursor - at the opening bracket; left after the closing one.
   * @returns the character, or nothing when none can be written, which clears `isSupported`.
   */
  readClass(cursor: IPatternCursor): string {
    cursor.index += 1;
    const isNegated = cursor.source[cursor.index] === '^';
    if (isNegated) {
      cursor.index += 1;
    }
    const matchers = this.readClassMembers(cursor);
    const character = matchers === null ? null : this.pickClassCharacter(matchers, isNegated);
    if (character === null) {
      cursor.isSupported = false;
    }
    return character ?? '';
  }

  /**
   * Reads the members of a class up to and past its closing bracket.
   *
   * @returns the members, or `null` when one cannot be written.
   */
  private readClassMembers(cursor: IPatternCursor): IPatternMatcher[] | null {
    const matchers: IPatternMatcher[] = [];
    while (cursor.index < cursor.source.length && cursor.source[cursor.index] !== ']') {
      const matcher = this.readClassMember(cursor);
      if (matcher === null) {
        return null;
      }
      matchers.push(matcher);
    }
    cursor.index += 1;
    return matchers;
  }

  /**
   * Picks the character a class writes: its first member's, or for a negated class the first
   * printable ASCII character no member matches.
   */
  private pickClassCharacter(
    matchers: readonly IPatternMatcher[],
    isNegated: boolean,
  ): string | null {
    if (isNegated) {
      return this.findFirstPrintable((code) => matchers.every((matcher) => !matcher.test(code)));
    }
    return matchers[0]?.first ?? null;
  }

  /**
   * Reads one member of a class: a character, an escape, or a range of characters.
   */
  private readClassMember(cursor: IPatternCursor): IPatternMatcher | null {
    const start = this.readClassAtom(cursor);
    if (start?.isSingleCharacter !== true || !this.isRangeAhead(cursor)) {
      return start;
    }
    cursor.index += 1;
    return this.completeRange(start, this.readClassAtom(cursor));
  }

  /**
   * Whether the cursor is at the hyphen of a range, as in `a-z`, rather than a trailing `-`.
   */
  private isRangeAhead(cursor: IPatternCursor): boolean {
    return (
      cursor.source[cursor.index] === '-' &&
      cursor.index + 1 < cursor.source.length &&
      cursor.source[cursor.index + 1] !== ']'
    );
  }

  /**
   * Joins the two ends of a range into one member that matches every character between them.
   *
   * @returns the member, or `null` when an end is not one character.
   */
  private completeRange(
    start: IPatternMatcher,
    end: IPatternMatcher | null,
  ): IPatternMatcher | null {
    const low = start.first?.codePointAt(0);
    const high = end?.isSingleCharacter === true ? end.first?.codePointAt(0) : undefined;
    if (low === undefined || high === undefined) {
      return null;
    }
    return {
      first: start.first,
      test: (code) => code >= low && code <= high,
      isSingleCharacter: false,
    };
  }

  /**
   * Reads a literal character or an escape inside a class, where `\b` is a backspace.
   */
  private readClassAtom(cursor: IPatternCursor): IPatternMatcher | null {
    if (cursor.source[cursor.index] !== '\\') {
      return this.toCharacterMatcher(this.readCharacter(cursor));
    }
    if (cursor.source[cursor.index + 1] === 'b') {
      cursor.index += 2;
      return this.toCharacterMatcher('\b');
    }
    return this.readEscapeMatcher(cursor);
  }

  /**
   * Reads an escape from its backslash.
   *
   * @returns what it matches, or `null` for a back-reference, a Unicode property or a control letter.
   */
  private readEscapeMatcher(cursor: IPatternCursor): IPatternMatcher | null {
    const letter = cursor.source[cursor.index + 1] ?? '';
    cursor.index += 2;
    const classMatcher = this.toClassEscapeMatcher(letter);
    if (classMatcher !== null) {
      return classMatcher;
    }
    if (letter === 'x' || letter === 'u') {
      return this.toCharacterMatcher(this.readNumericEscape(cursor, letter));
    }
    return this.toLiteralEscapeMatcher(cursor, letter);
  }

  /**
   * Wraps a control escape such as `
`, or the character an identity escape such as `\.` stands for.
   *
   * @returns the matcher, or `null` for a back-reference, a Unicode property or a control letter.
   */
  private toLiteralEscapeMatcher(cursor: IPatternCursor, letter: string): IPatternMatcher | null {
    const control = controlEscapes.get(letter);
    const isFollowedByDigit = /\d/u.test(cursor.source[cursor.index] ?? '');
    if (control !== undefined && !isFollowedByDigit) {
      return this.toCharacterMatcher(control);
    }
    return letter === '' || /[\dcpPk]/u.test(letter) ? null : this.toCharacterMatcher(letter);
  }

  /**
   * Wraps `\d`, `\w`, `\s` or an upper-case negation, or `null` when the letter is none of them.
   */
  private toClassEscapeMatcher(letter: string): IPatternMatcher | null {
    const classTest = classEscapes.get(letter.toLowerCase());
    if (classTest === undefined) {
      return null;
    }
    const test =
      letter === letter.toLowerCase() ? classTest : (code: number): boolean => !classTest(code);
    return { first: this.findFirstPrintable(test), test, isSingleCharacter: false };
  }

  /**
   * Reads the digits of `\xHH`, `\uHHHH` or `\u{H…}`, after the letter.
   *
   * @returns the character, or `null` when the digits are not there.
   */
  private readNumericEscape(cursor: IPatternCursor, letter: string): string | null {
    const rest = cursor.source.slice(cursor.index);
    const match =
      letter === 'x'
        ? /^([0-9a-fA-F]{2})/u.exec(rest)
        : /^(?:([0-9a-fA-F]{4})|\{([0-9a-fA-F]+)\})/u.exec(rest);
    const digits = match?.[1] ?? match?.[2];
    if (match === null || digits === undefined) {
      return null;
    }
    cursor.index += match[0].length;
    const codePoint = Number.parseInt(digits, 16);
    return codePoint > maxCodePoint ? null : String.fromCodePoint(codePoint);
  }

  /**
   * Reads one literal character, a whole code point.
   */
  private readCharacter(cursor: IPatternCursor): string {
    const character = String.fromCodePoint(cursor.source.codePointAt(cursor.index) ?? 0);
    cursor.index += character.length;
    return character;
  }

  /**
   * Wraps one character as the matcher of itself, or `null` when there is none.
   */
  private toCharacterMatcher(character: string | null): IPatternMatcher | null {
    if (character === null) {
      return null;
    }
    const codePoint = character.codePointAt(0);
    return { first: character, test: (code) => code === codePoint, isSingleCharacter: true };
  }

  /**
   * Finds the first printable ASCII character a test accepts.
   */
  private findFirstPrintable(test: (codePoint: number) => boolean): string | null {
    for (let code = firstPrintable; code <= lastPrintable; code += 1) {
      if (test(code)) {
        return String.fromCharCode(code);
      }
    }
    return null;
  }
}
