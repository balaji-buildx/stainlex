/**
 * One item of the export list that no file can show, so the check lists it and never claims it.
 */
export interface IManualExportItem {
  /** The item's number in the export list, such as `X4`. */
  id: string;
  /** What the customer exports by hand, in one sentence. */
  description: string;
}
