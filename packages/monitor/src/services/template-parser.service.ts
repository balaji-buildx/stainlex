import { TemplateTokenKind } from '../enums/template-token-kind.enum.js';
import type { ITemplateToken } from '../interfaces/i-template-token.js';

/** `\{{` (a literal `{{`), or `{{name}}` / `{{env.NAME}}` with optional blanks inside the braces. */
const templatePattern = /\\\{\{|\{\{\s*(env\.)?([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/**
 * Splits a templated text into literal text, variable reads and environment reads (appendix A.2).
 *
 * @remarks
 * There are no other expressions: a `{{…}}` that is neither a name nor `env.NAME` stays literal text.
 */
export class TemplateParserService {
  /**
   * Finds every template in a text.
   *
   * @param text - the text as written.
   * @returns the pieces in order: the text between templates, each `\{{` as a literal `{{`, each `{{name}}` as a
   *   variable and each `{{env.NAME}}` as an environment name. Empty text gives no pieces.
   */
  parse(text: string): ITemplateToken[] {
    const tokens: ITemplateToken[] = [];
    let copiedUpTo = 0;
    for (const match of text.matchAll(templatePattern)) {
      if (match.index > copiedUpTo) {
        tokens.push({ kind: TemplateTokenKind.literal, text: text.slice(copiedUpTo, match.index) });
      }
      tokens.push(this.toToken(match));
      copiedUpTo = match.index + match[0].length;
    }
    if (copiedUpTo < text.length) {
      tokens.push({ kind: TemplateTokenKind.literal, text: text.slice(copiedUpTo) });
    }
    return tokens;
  }

  /** The token one match stands for. */
  private toToken(match: RegExpMatchArray): ITemplateToken {
    const name = match[2];
    if (name === undefined) {
      return { kind: TemplateTokenKind.literal, text: '{{' };
    }
    return {
      kind: match[1] === undefined ? TemplateTokenKind.variable : TemplateTokenKind.environment,
      text: name,
    };
  }
}
