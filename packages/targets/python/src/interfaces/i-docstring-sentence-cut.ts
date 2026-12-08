import type { IPythonDocstringBlock } from './i-python-docstring-block.js';

/**
 * A method docstring's first paragraph cut after its first sentence, each half keeping the lines it
 * was wrapped into (task 432-M).
 */
export interface IDocstringSentenceCut {
  /** The first sentence's lines, the first of which goes on the opening line. */
  sentence: readonly string[];
  /** The rest of the paragraph, as a paragraph of its own. */
  remainder: IPythonDocstringBlock;
}
