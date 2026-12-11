import type { TemplateTokenKind } from '../enums/template-token-kind.enum.js';

/** One piece of a templated text, in the order it is written. */
export interface ITemplateToken {
  /** What the piece is. */
  kind: TemplateTokenKind;
  /** The literal text, the variable name, or the environment name without its `env.` prefix. */
  text: string;
}
