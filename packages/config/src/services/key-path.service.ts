import type { IDiagnosticLocation } from '@stainlex/diagnostics';

import type { IConfigDocument } from '../interfaces/i-config-document.js';

/** A key name that needs no quoting: not empty, and free of the characters the syntax uses. */
const plainNamePattern = /^[^.[\]"]+$/;

/** A sequence-index token, `[0]`. */
const indexTokenPattern = /^\[\d+\]$/;

/**
 * One step of a key path: `.name` (no dot at the start), `[n]`, or `["quoted name"]`. Sticky, so
 * parsing walks the string token by token and stops at anything malformed.
 */
const keyPathTokenPattern = /(?:^|\.)([^.[\]"]+)|(\[\d+\])|\[("(?:[^"\\]|\\.)*")\]/y;

/** The wildcard pattern tokens: one map name, and one sequence item. */
const anyNameToken = '*';
const anyIndexToken = '[]';

/** The top-level key that holds the resources. */
const resourcesSection = 'resources';

/** The key of a resource that holds its sub-resources, each of the resource shape. */
const subresourcesKey = 'subresources';

/**
 * The top-level keys that hold one item or a list of them, documented only in the list form: one
 * `pagination` scheme or a list of named schemes (F13).
 */
const singleOrListSections: readonly string[] = ['pagination'];

/**
 * Writes, reads and matches config key paths.
 *
 * @remarks
 * A key path is a sequence of tokens: a key name, or a sequence index written `[n]`. Its text form
 * is dotted (`client_settings.opts.api_key`), with `[n]` for an index and a JSON-quoted `["…"]` for
 * a name that contains `.`, `[`, `]` or `"`, so every text form names exactly one key.
 *
 * A key pattern (`resources.*.methods.*`, `pagination[].name`) is the wiki's notation: `*` matches
 * one name, `[]` one index. Two pattern rules come from the key mapping page:
 * - a name that contains a dot is written unescaped (`openapi.code_samples.bump.sh`), so a literal
 *   may span several pattern tokens;
 * - `resources.*` also matches nested sub-resources (`resources.*.subresources.*`), which share the
 *   resource shape.
 * - a single item of a key that takes one item or a list (`pagination.name`) matches the list form
 *   (`pagination[].name`), which is the only one the wiki documents.
 */
export class KeyPathService {
  private readonly patternTokensByPattern = new Map<string, readonly string[]>();

  /**
   * Builds the token for one path step.
   *
   * @param segment - a key name, or a sequence index as decimal digits.
   * @param isSequenceItem - whether the segment is a sequence index.
   * @returns the token: the name itself, or `[n]` for an index.
   */
  toToken(segment: string, isSequenceItem: boolean): string {
    return isSequenceItem ? `[${segment}]` : segment;
  }

  /**
   * Locates a key of the config, for a finding about it.
   *
   * @param document - the config document, whose positions locate the key.
   * @param tokens - the key's tokens, from the root.
   * @returns the key's location in the config, or a config location of `null` when the key is
   *   not written there.
   */
  locateConfigKey(document: IConfigDocument, tokens: readonly string[]): IDiagnosticLocation {
    return {
      spec: null,
      config: document.positions.positionOf(this.format(tokens)),
      surface: null,
    };
  }

  /**
   * Writes tokens as a key path.
   *
   * @param tokens - names and `[n]` index tokens, from the root.
   * @returns the text form, for example `pagination[0].name`.
   */
  format(tokens: readonly string[]): string {
    return tokens
      .map((token, position) => {
        if (indexTokenPattern.test(token)) {
          return token;
        }
        if (!plainNamePattern.test(token)) {
          return `[${JSON.stringify(token)}]`;
        }
        return position === 0 ? token : `.${token}`;
      })
      .join('');
  }

  /**
   * Reads a key path back into tokens.
   *
   * @param keyPath - a key path as `format` writes it.
   * @returns its tokens. Anything after a malformed step is kept as one final name, so an
   *   unexpected path is still looked up rather than dropped.
   */
  parse(keyPath: string): readonly string[] {
    const tokens: string[] = [];
    keyPathTokenPattern.lastIndex = 0;
    while (keyPathTokenPattern.lastIndex < keyPath.length) {
      const start = keyPathTokenPattern.lastIndex;
      const match = keyPathTokenPattern.exec(keyPath);
      if (match === null) {
        tokens.push(keyPath.slice(start));
        break;
      }
      tokens.push(match[1] ?? match[2] ?? this.unquote(match[3] ?? ''));
    }
    return tokens;
  }

  /**
   * Tells whether a key path is exactly a key the pattern describes.
   *
   * @param keyPattern - a pattern in the wiki's notation.
   * @param tokens - the key path's tokens.
   * @returns `true` when every token is consumed and the whole pattern is used.
   */
  matches(keyPattern: string, tokens: readonly string[]): boolean {
    const patternTokens = this.toPatternTokens(keyPattern);
    return this.consumePath(patternTokens, tokens) === patternTokens.length;
  }

  /**
   * Tells whether a key path is a strict ancestor of the keys a pattern describes, that is a
   * container one of whose descendants the pattern names.
   *
   * @param keyPattern - a pattern in the wiki's notation.
   * @param tokens - the key path's tokens.
   * @returns `true` when the path matches a strict prefix of the pattern.
   * @remarks
   * A `subresources` map (`resources.a.subresources`) holds resources, so it is an ancestor of every
   * `resources.*` pattern, as `resources` is: its keys are sub-resources, which share the resource
   * shape.
   */
  isAncestorOf(keyPattern: string, tokens: readonly string[]): boolean {
    const patternTokens = this.toPatternTokens(keyPattern);
    const consumed = this.consumePath(
      patternTokens,
      this.isSubresourceMap(tokens) ? [resourcesSection] : tokens,
    );
    return consumed !== null && consumed < patternTokens.length;
  }

  /**
   * Splits a pattern into tokens, once per pattern.
   *
   * @param keyPattern - for example `diagnostics.ignored.*[].reason`.
   * @returns for example `['diagnostics', 'ignored', '*', '[]', 'reason']`.
   */
  toPatternTokens(keyPattern: string): readonly string[] {
    const cached = this.patternTokensByPattern.get(keyPattern);
    if (cached !== undefined) {
      return cached;
    }
    const tokens = keyPattern
      .split('.')
      .flatMap((part) =>
        part.endsWith(anyIndexToken)
          ? [part.slice(0, -anyIndexToken.length), anyIndexToken]
          : [part],
      );
    this.patternTokensByPattern.set(keyPattern, tokens);
    return tokens;
  }

  /**
   * Tells whether a token is a sequence index.
   *
   * @param token - a key-path token.
   * @returns `true` for `[n]`.
   */
  isIndexToken(token: string): boolean {
    return indexTokenPattern.test(token);
  }

  /**
   * Tells whether a pattern token is a wildcard.
   *
   * @param patternToken - one token of a pattern.
   * @returns `true` for `*` and `[]`.
   */
  isWildcard(patternToken: string): boolean {
    return patternToken === anyNameToken || patternToken === anyIndexToken;
  }

  /**
   * Matches every path token against the start of a pattern.
   *
   * @param patternTokens - the pattern's tokens.
   * @param tokens - the key path's tokens. Sub-resources are folded into their resource first, and
   *   a single item of a one-or-a-list key is read as the list's first item.
   * @returns how many pattern tokens the whole path consumed, or `null` when it does not match.
   */
  consumePath(patternTokens: readonly string[], tokens: readonly string[]): number | null {
    return this.consumeFrom(patternTokens, this.toListForm(this.foldSubresources(tokens)), 0, 0);
  }

  private consumeFrom(
    patternTokens: readonly string[],
    tokens: readonly string[],
    patternPosition: number,
    tokenPosition: number,
  ): number | null {
    const token = tokens[tokenPosition];
    if (token === undefined) {
      return patternPosition;
    }
    const patternToken = patternTokens[patternPosition];
    if (
      patternToken === undefined ||
      this.isIndexToken(token) !== (patternToken === anyIndexToken)
    ) {
      return null;
    }
    const literalLength = this.measureLiteral(patternTokens, patternPosition, token);
    return literalLength === null
      ? null
      : this.consumeFrom(patternTokens, tokens, patternPosition + literalLength, tokenPosition + 1);
  }

  /**
   * Counts the pattern tokens one path token consumes: one for a wildcard or an equal name, several
   * for a dotted name the pattern writes unescaped (`bump.sh` against `bump`, `sh`).
   */
  private measureLiteral(
    patternTokens: readonly string[],
    patternPosition: number,
    token: string,
  ): number | null {
    if (this.isWildcard(patternTokens[patternPosition] ?? '')) {
      return 1;
    }
    for (let end = patternPosition + 1; end <= patternTokens.length; end += 1) {
      if (patternTokens.slice(patternPosition, end).join('.') === token) {
        return end - patternPosition;
      }
    }
    return null;
  }

  /**
   * Rewrites `resources.a.subresources.b.…` as `resources.b.…`, because a sub-resource has the
   * shape of a resource and the wiki documents its keys only once, under `resources.*`.
   */
  private foldSubresources(tokens: readonly string[]): readonly string[] {
    let folded = tokens;
    while (folded[0] === resourcesSection && folded[2] === subresourcesKey && folded.length > 3) {
      folded = [resourcesSection, ...folded.slice(3)];
    }
    return folded;
  }

  /**
   * Rewrites `pagination.name` as `pagination[0].name`: a key that takes one item or a list is
   * documented in the list form only, and a single item has the shape of one list item.
   */
  private toListForm(tokens: readonly string[]): readonly string[] {
    const [section, child, ...rest] = tokens;
    const isSingleItem =
      section !== undefined &&
      child !== undefined &&
      singleOrListSections.includes(section) &&
      !this.isIndexToken(child);
    return isSingleItem ? [section, this.toToken('0', true), child, ...rest] : tokens;
  }

  /** Whether a key path is a `subresources` map: one name under it folds to a top-level resource. */
  private isSubresourceMap(tokens: readonly string[]): boolean {
    return (
      tokens[0] === resourcesSection &&
      tokens.at(-1) === subresourcesKey &&
      this.foldSubresources([...tokens, anyNameToken]).length === 2
    );
  }

  /**
   * Reads the value at a key path of the config's data (M5b task 460, moved from `EditionService`
   * so the unhonoured-key report reads values the same way).
   *
   * @remarks
   * Walks the data rather than the interface because the registry names keys as data, and a key
   * the config interface does not model (`targets.python.options.use_uv`) is still readable.
   *
   * @param data - the config's data, validated or not.
   * @param tokens - the key path's name tokens.
   * @returns the value, or `undefined` when no such key is set.
   */
  readValue(data: unknown, tokens: readonly string[]): unknown {
    let current: unknown = data;
    for (const token of tokens) {
      if (typeof current !== 'object' || current === null) {
        return undefined;
      }
      current = Reflect.get(current, token);
    }
    return current;
  }

  private unquote(quoted: string): string {
    const name: unknown = JSON.parse(quoted);
    return typeof name === 'string' ? name : quoted;
  }
}
