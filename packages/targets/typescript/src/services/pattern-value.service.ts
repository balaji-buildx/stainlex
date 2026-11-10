import { PatternFailure } from '../enums/pattern-failure.enum.js';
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
 * minimum, then raises the first unbounded quantifier until the minimum length holds, and when the
 * pattern has none, the bounded quantifiers toward their maximum, in order. Whatever it
 * writes is checked against the pattern itself, so a value is never wrong, only absent: a lookaround,
 * a group no value is written for or lengths no raise can meet give `null`. Every method is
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
    const minimal = this.generateMinimal(pattern, minLength ?? 0, maxLength, matcher);
    return minimal === '' ? this.raiseEmpty(pattern, maxLength, matcher) : minimal;
  }

  /**
   * Whether a text matches a pattern and the length bounds, which is how a test value takes its own
   * name when the schema allows it (T9).
   *
   * @param pattern - the regular expression, matched with the `u` flag.
   * @param text - the candidate.
   * @param minLength - the shortest the string may be, or `null`.
   * @param maxLength - the longest the string may be, or `null`.
   * @returns whether the text is a valid value; `false` for a pattern that does not compile.
   */
  accepts(
    pattern: string,
    text: string,
    minLength: number | null,
    maxLength: number | null,
  ): boolean {
    const matcher = this.compile(pattern);
    return (
      matcher !== null &&
      this.measure(text) >= (minLength ?? 0) &&
      this.isAccepted(text, matcher, maxLength)
    );
  }

  /**
   * Says why `generate` gave no value for a pattern, so a finding names the real cause (F-2). Called
   * only after `generate` has given `null`.
   *
   * @remarks
   * A pattern that does not compile is reported as `unwritableConstruct`: no value is written for it.
   *
   * @param pattern - the regular expression, as the spec writes it.
   * @param minLength - the shortest the string may be, or `null`.
   * @param maxLength - the longest the string may be, or `null`.
   * @returns `unwritableConstruct` when the walk at zero raise writes nothing, `unreachedLength` when
   *   no raise reaches `minLength` or the shortest value passes `maxLength`, else `valueRejected`.
   */
  explainFailure(
    pattern: string,
    minLength: number | null,
    maxLength: number | null,
  ): PatternFailure {
    if (this.compile(pattern) === null || this.walk(pattern, 0, 0) === null) {
      return PatternFailure.unwritableConstruct;
    }
    for (const raise of this.raiseWalks(pattern)) {
      const candidate = this.reachLength(raise, minLength ?? 0);
      if (candidate !== null) {
        return maxLength !== null && this.measure(candidate) > maxLength
          ? PatternFailure.unreachedLength
          : PatternFailure.valueRejected;
      }
    }
    return PatternFailure.unreachedLength;
  }

  /**
   * Whether a pattern certainly refuses a text: it compiles, and the text does not match it (T8b).
   *
   * @param pattern - the regular expression, matched with the `u` flag.
   * @param text - the candidate.
   * @returns `false` for a pattern that does not compile, whose verdict is not known.
   */
  rejects(pattern: string, text: string): boolean {
    const matcher = this.compile(pattern);
    return matcher !== null && !matcher.test(text);
  }

  /**
   * Walks the pattern at its minimum, raising the first unbounded quantifier and then the bounded
   * ones until `required` holds.
   *
   * @param pattern - the regular expression.
   * @param required - the shortest the string may be.
   * @param maxLength - the longest the string may be, or `null`.
   * @param matcher - the compiled pattern.
   * @returns the string, or `null` when no raise reaches the length or the result is rejected.
   */
  private generateMinimal(
    pattern: string,
    required: number,
    maxLength: number | null,
    matcher: RegExp,
  ): string | null {
    for (const raise of this.raiseWalks(pattern)) {
      const candidate = this.reachLength(raise, required);
      if (candidate !== null) {
        return this.isAccepted(candidate, matcher, maxLength) ? candidate : null;
      }
    }
    return null;
  }

  /**
   * The two ways the walk is raised, in order: the first unbounded quantifier, then the bounded ones.
   *
   * @param pattern - the regular expression.
   * @returns walks of the pattern that take the number of extra repetitions.
   */
  private raiseWalks(pattern: string): Array<(extra: number) => string | null> {
    return [
      (extra: number): string | null => this.walk(pattern, extra, 0),
      (extra: number): string | null => this.walk(pattern, 0, extra),
    ];
  }

  /**
   * Replaces an empty match with one that has a character, by raising the first unbounded quantifier
   * (else the bounded ones) once, so a path parameter is not empty (T9, stainlex's own rule,
   * UNCONFIRMED against Stainless). Keeps `''` when that raise gives nothing longer that the pattern
   * accepts, or the schema's maximum is `0`.
   *
   * @remarks
   * The walk takes the first alternative, so a pattern whose first alternative is empty, such as
   * `^(|[a-z]+)$`, keeps `''`: raising a quantifier never leaves that branch.
   *
   * @param pattern - the regular expression.
   * @param maxLength - the longest the string may be, or `null`.
   * @param matcher - the compiled pattern.
   * @returns the non-empty match, or `''`.
   */
  private raiseEmpty(pattern: string, maxLength: number | null, matcher: RegExp): string {
    for (const candidate of [this.walk(pattern, 1, 0), this.walk(pattern, 0, 1)]) {
      if (
        candidate !== null &&
        candidate !== '' &&
        this.isAccepted(candidate, matcher, maxLength)
      ) {
        return candidate;
      }
    }
    return '';
  }

  /**
   * Raises one kind of quantifier a repetition at a time until the string has the minimum length.
   *
   * @param raise - walks the pattern with that many extra repetitions.
   * @param required - the minimum length.
   * @returns the first string that is long enough, or `null` when the raise stops growing it.
   */
  private reachLength(raise: (extra: number) => string | null, required: number): string | null {
    let previousLength = -1;
    for (let extra = 0; extra <= required; extra += 1) {
      const candidate = raise(extra);
      if (candidate === null) {
        return null;
      }
      const length = this.measure(candidate);
      if (length >= required) {
        return candidate;
      }
      if (length === previousLength) {
        return null;
      }
      previousLength = length;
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
   * Walks the whole pattern once, with the first unbounded quantifier raised by `extraRepetitions`
   * and the bounded ones by `extraBoundedRepetitions`, each up to its maximum.
   *
   * @returns the string, or `null` when the pattern holds a construct no value is written for.
   */
  private walk(
    pattern: string,
    extraRepetitions: number,
    extraBoundedRepetitions: number,
  ): string | null {
    const cursor: IPatternCursor = {
      source: pattern,
      index: 0,
      extraRepetitions,
      extraBoundedRepetitions,
      captures: [],
      captureNames: new Map(),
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
      const { extraRepetitions, extraBoundedRepetitions, isSupported } = cursor;
      this.readSequence(cursor);
      cursor.extraRepetitions = extraRepetitions;
      cursor.extraBoundedRepetitions = extraBoundedRepetitions;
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
   * asks: its minimum, plus the raise when it is the first unbounded one, or plus what is left of the
   * bounded raise, up to its maximum. An atom that spent the raise while it was read, such as a group
   * holding the raised quantifier, is written at least once under a `?` or `*`, so the raise reaches
   * the string.
   */
  private readQuantified(cursor: IPatternCursor): string {
    const raiseBeforeAtom = cursor.extraRepetitions + cursor.extraBoundedRepetitions;
    const capturesBeforeAtom = cursor.captures.length;
    const atom = this.readAtom(cursor);
    const isRaiseSpentInAtom =
      cursor.extraRepetitions + cursor.extraBoundedRepetitions < raiseBeforeAtom;
    const quantifier = this.readQuantifier(cursor);
    if (quantifier === null) {
      return atom;
    }
    const count = quantifier.min + this.takeRaise(cursor, quantifier);
    const repeats = Math.min(
      quantifier.max ?? Infinity,
      isRaiseSpentInAtom ? Math.max(count, 1) : count,
    );
    if (repeats === 0) {
      // A group written no times did not take part, so a back-reference to it matches nothing.
      cursor.captures.fill('', capturesBeforeAtom);
    }
    return atom.repeat(repeats);
  }

  /**
   * Takes the extra repetitions a quantifier gets: an unbounded one takes the whole raise, a bounded
   * one what is left of the bounded raise up to its maximum.
   */
  private takeRaise(cursor: IPatternCursor, quantifier: IPatternQuantifier): number {
    if (quantifier.max === null) {
      const taken = cursor.extraRepetitions;
      cursor.extraRepetitions = 0;
      return taken;
    }
    const taken = Math.min(cursor.extraBoundedRepetitions, quantifier.max - quantifier.min);
    cursor.extraBoundedRepetitions -= taken;
    return taken;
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
   * Reads a group, which is its first alternative, and keeps the text of a capturing group for the
   * back-references after it (task 500, stainlex's own rule, UNCONFIRMED against Stainless). A
   * lookaround, and any other `(?` form but a non-capturing or a named group, is a construct no value
   * is written for.
   */
  private readGroup(cursor: IPatternCursor): string {
    cursor.index += 1;
    stickyGroupOpening.lastIndex = cursor.index;
    const opening = stickyGroupOpening.exec(cursor.source)?.[0] ?? null;
    cursor.index += opening?.length ?? 0;
    const captureIndex = this.openGroup(cursor, opening);
    const text = this.readAlternation(cursor);
    if (captureIndex !== null) {
      cursor.captures[captureIndex] = text;
    }
    const isClosed = cursor.source[cursor.index] === ')';
    cursor.isSupported &&= isClosed;
    cursor.index += isClosed ? 1 : 0;
    return text;
  }

  /**
   * Decides what a group's opening is: a plain or named group is numbered as a capture, a
   * non-capturing one is not, and any other form (a lookaround) is a construct no value is written for.
   *
   * @param cursor - the walk, after the opening.
   * @param opening - what follows the parenthesis (`?:`, `?<name>`, `?=`, …), or `null` for a plain group.
   * @returns the index of the group in `captures`, or `null` when it is not a capture.
   */
  private openGroup(cursor: IPatternCursor, opening: string | null): number | null {
    const isNamed = opening !== null && /^\?<[A-Za-z_$]/u.test(opening);
    const isCapturing = opening === null || isNamed;
    cursor.isSupported &&= isCapturing || opening === '?:';
    return isCapturing ? this.openCapture(cursor, opening) : null;
  }

  /**
   * Numbers a capturing group as its parenthesis opens, and names it when it is a named one.
   *
   * @param cursor - the walk.
   * @param opening - the group's `?<name>` opening, or `null` for a plain group.
   * @returns the group's index in `captures`.
   */
  private openCapture(cursor: IPatternCursor, opening: string | null): number {
    const captureIndex = cursor.captures.push('') - 1;
    if (opening !== null) {
      cursor.captureNames.set(opening.slice(2, -1), captureIndex);
    }
    return captureIndex;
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
