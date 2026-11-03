import type { IPatternCursor } from '../interfaces/i-pattern-cursor.js';
import type { IPatternQuantifier } from '../interfaces/i-pattern-quantifier.js';
import type { PatternCharacterService } from './pattern-character.service.js';

const stickyBraces = /\{(\d+)(?:(,)(\d*))?\}/uy;
const stickyGroupOpening = /\?(?::|<[A-Za-z_$][\w$]*>|[=!]|<[=!])?/uy;

/**
 * Derives a string that matches a regular expression, for a test value (F35, D41).
 *
 * @remarks
 * The walk takes the first alternative, the first member of each class and each quantifier's
 * minimum, then raises the first unbounded quantifier until the minimum length holds. Whatever it
 * writes is checked against the pattern itself, so a value is never wrong, only absent: a lookaround,
 * a back-reference, a Unicode property or lengths no raise can meet give `null`. Every method is
 * pure apart from advancing the cursor it is given.
 */
export class PatternValueService {
  /**
   * @param patternCharacterService - reads the escapes and classes.
   */
  constructor(private readonly patternCharacterService: PatternCharacterService) {}

  /**
   * Derives a string that matches a pattern and its length bounds.
   *
   * @param pattern - the regular expression, as the spec writes it, matched with the `u` flag.
   * @param minLength - the shortest the string may be, or `null`.
   * @param maxLength - the longest the string may be, or `null`.
   * @returns the string, or `null` when none can be derived.
   */
  generate(pattern: string, minLength: number | null, maxLength: number | null): string | null {
    const matcher = this.compile(pattern);
    if (matcher === null) {
      return null;
    }
    const required = minLength ?? 0;
    for (let extra = 0; extra <= required; extra += 1) {
      const candidate = this.walk(pattern, extra);
      if (candidate === null) {
        return null;
      }
      const length = this.measure(candidate);
      if (length >= required) {
        return this.isAccepted(candidate, matcher, maxLength) ? candidate : null;
      }
    }
    return null;
  }

  /**
   * Whether a candidate that is long enough is also short enough and matches the pattern.
   */
  private isAccepted(candidate: string, matcher: RegExp, maxLength: number | null): boolean {
    return (maxLength === null || this.measure(candidate) <= maxLength) && matcher.test(candidate);
  }

  /**
   * Compiles the pattern as the generated tests' server does, or `null` when it is not valid.
   */
  private compile(pattern: string): RegExp | null {
    try {
      return new RegExp(pattern, 'u');
    } catch {
      return null;
    }
  }

  /**
   * Counts the characters of a string the way a schema's lengths do, by code point.
   */
  private measure(text: string): number {
    return Array.from(text).length;
  }

  /**
   * Walks the whole pattern once, with the first unbounded quantifier raised by `extraRepetitions`.
   *
   * @returns the string, or `null` when the pattern holds a construct no value is written for.
   */
  private walk(pattern: string, extraRepetitions: number): string | null {
    const cursor: IPatternCursor = {
      source: pattern,
      index: 0,
      extraRepetitions,
      isSupported: true,
    };
    const text = this.readAlternation(cursor);
    return cursor.isSupported && cursor.index === pattern.length ? text : null;
  }

  /**
   * Reads alternatives up to a closing parenthesis or the end, and writes the first. The others are
   * read only to find where they end, so what they hold neither refuses the pattern nor spends the
   * raise.
   */
  private readAlternation(cursor: IPatternCursor): string {
    const first = this.readSequence(cursor);
    while (cursor.source[cursor.index] === '|') {
      cursor.index += 1;
      const { extraRepetitions, isSupported } = cursor;
      this.readSequence(cursor);
      cursor.extraRepetitions = extraRepetitions;
      cursor.isSupported = isSupported;
    }
    return first;
  }

  /**
   * Reads quantified atoms up to an alternation bar, a closing parenthesis or the end.
   */
  private readSequence(cursor: IPatternCursor): string {
    let text = '';
    while (
      cursor.index < cursor.source.length &&
      !'|)'.includes(cursor.source[cursor.index] ?? '')
    ) {
      text += this.readQuantified(cursor);
    }
    return text;
  }

  /**
   * Reads one atom and the quantifier after it, and writes the atom as many times as the quantifier
   * asks, its minimum plus the raise when it is the first unbounded one.
   */
  private readQuantified(cursor: IPatternCursor): string {
    const atom = this.readAtom(cursor);
    const quantifier = this.readQuantifier(cursor);
    if (quantifier === null) {
      return atom;
    }
    let count = quantifier.min;
    if (quantifier.max === null) {
      count += cursor.extraRepetitions;
      cursor.extraRepetitions = 0;
    }
    return atom.repeat(count);
  }

  /**
   * Reads one atom: a group, a class, an escape, a dot, an anchor or a literal character.
   */
  private readAtom(cursor: IPatternCursor): string {
    const character = cursor.source.charAt(cursor.index);
    switch (character) {
      case '(':
        return this.readGroup(cursor);
      case '[':
        return this.patternCharacterService.readClass(cursor);
      case '\\':
        return this.patternCharacterService.readEscape(cursor);
      case '.':
        cursor.index += 1;
        return 'a';
      case '^':
      case '$':
        cursor.index += 1;
        return '';
      default: {
        const literal = String.fromCodePoint(cursor.source.codePointAt(cursor.index) ?? 0);
        cursor.index += literal.length;
        return literal;
      }
    }
  }

  /**
   * Reads a group, which is its first alternative. A lookaround, and any other `(?` form but a
   * non-capturing or a named group, is a construct no value is written for.
   */
  private readGroup(cursor: IPatternCursor): string {
    cursor.index += 1;
    stickyGroupOpening.lastIndex = cursor.index;
    const match = stickyGroupOpening.exec(cursor.source);
    if (match !== null) {
      cursor.index += match[0].length;
      const isGroup = match[0] === '?:' || /^\?<[A-Za-z_$]/u.test(match[0]);
      cursor.isSupported &&= isGroup;
    }
    const text = this.readAlternation(cursor);
    if (cursor.source[cursor.index] === ')') {
      cursor.index += 1;
    } else {
      cursor.isSupported = false;
    }
    return text;
  }

  /**
   * Reads the quantifier after an atom, with its lazy mark, or `null` when there is none.
   */
  private readQuantifier(cursor: IPatternCursor): IPatternQuantifier | null {
    const symbol = cursor.source[cursor.index];
    const quantifier = symbol === '{' ? this.readBraces(cursor) : this.readSymbol(cursor, symbol);
    if (quantifier !== null && cursor.source[cursor.index] === '?') {
      cursor.index += 1;
    }
    return quantifier;
  }

  /**
   * Reads `*`, `+` or `?`.
   */
  private readSymbol(
    cursor: IPatternCursor,
    symbol: string | undefined,
  ): IPatternQuantifier | null {
    if (symbol !== '*' && symbol !== '+' && symbol !== '?') {
      return null;
    }
    cursor.index += 1;
    return { min: symbol === '+' ? 1 : 0, max: symbol === '?' ? 1 : null };
  }

  /**
   * Reads `{n}`, `{n,}` or `{n,m}`.
   */
  private readBraces(cursor: IPatternCursor): IPatternQuantifier | null {
    stickyBraces.lastIndex = cursor.index;
    const match = stickyBraces.exec(cursor.source);
    if (match === null) {
      return null;
    }
    cursor.index += match[0].length;
    const min = Number(match[1]);
    if (match[2] === undefined) {
      return { min, max: min };
    }
    return { min, max: match[3] === '' ? null : Number(match[3]) };
  }
}
