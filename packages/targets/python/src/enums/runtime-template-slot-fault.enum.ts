/**
 * What is wrong with a Python runtime template's slots (`RuntimeTemplateSlotException`). Unconfirmed
 * name.
 */
export enum RuntimeTemplateSlotFault {
  /** A slot the file must have has no marker in it. */
  missing = 'missing',
  /** A marker names a slot the file does not have. */
  unknown = 'unknown',
  /** A marker is left after filling: unclosed, nested or stray. */
  leftover = 'leftover',
}
