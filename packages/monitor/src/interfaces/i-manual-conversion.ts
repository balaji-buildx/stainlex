/**
 * Why a Runscope value is not converted and what to do by hand: the `reason` and `action` of a `manual` import item
 * (F48, mapping page sections 7 and 9).
 */
export interface IManualConversion {
  /** What was found and why it is not converted; never a secret value. */
  reason: string;
  /** What to do by hand. */
  action: string;
}
