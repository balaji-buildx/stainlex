import type { IGoStructFieldDeclaration } from './i-go-struct-field-declaration.js';

/**
 * One Go struct type for the renderer to lay out.
 */
export interface IGoStructDeclaration {
  /** The type's name. */
  name: string;
  /** Its doc comment's text, or `null`. */
  description: string | null;
  /** Its fields in declaration order. */
  fields: readonly IGoStructFieldDeclaration[];
}
