/**
 * The tips a copy of a config branch's own custom code starts from.
 */
export interface IConfigBranchTips {
  /** `<B>`'s tip: the code to copy, and the value of the copy's trailer. */
  readonly configTip: string;
  /** `integrated/<B>`'s tip, which `<B>` contains. */
  readonly integratedTip: string;
}
