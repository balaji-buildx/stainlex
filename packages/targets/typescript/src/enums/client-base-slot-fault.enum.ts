/**
 * What is wrong with the client base template's slots or their fills, as
 * `ClientBaseSlotException` reports it. Every fault is a mistake in stainlex, never in the user's input.
 */
export enum ClientBaseSlotFault {
  /** A `ClientBaseSlot` member has no marker in the template. */
  missing = 'missing',
  /** A `ClientBaseSlot` member is marked twice in the template. */
  duplicate = 'duplicate',
  /** A marker in the template names no `ClientBaseSlot` member. */
  unknown = 'unknown',
  /** A `ClientBaseSlot` member has no fill. */
  unfilled = 'unfilled',
  /** Two slot writers fill one slot. */
  filledTwice = 'filledTwice',
  /**
   * A marker the engine cannot read: an unclosed block, an end with no open block, a block opened
   * inside another, or a value marker with no stand-in token.
   */
  leftover = 'leftover',
}
