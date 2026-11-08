import type { IReadmeOptionExampleText } from './i-readme-option-example-text.js';

/**
 * The text of a README section that sets one option on the client and on a single request.
 */
export interface IReadmeSlotSectionText extends IReadmeOptionExampleText {
  /** The section's heading line, with its `#` marks. */
  heading: string;
  /** The sentence that introduces the code. */
  prose: string;
}
