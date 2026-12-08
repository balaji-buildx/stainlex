import type { GoValueKeyword } from '../enums/go-value-keyword.enum.js';

import type { IGoValueEntry } from './i-go-value-entry.js';

/**
 * One parenthesised Go `const` or `var` block for the renderer to lay out.
 */
export interface IGoValueBlock {
  /** Whether the block is `const` or `var`. */
  keyword: GoValueKeyword;
  /** Its doc comment's text, or `null`. */
  description: string | null;
  /** Its entries in declaration order. */
  entries: readonly IGoValueEntry[];
}
