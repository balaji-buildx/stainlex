/**
 * One request parameter or response field of a proposed pagination scheme.
 */
export interface IPaginationFieldGuess {
  /** The wire name the spec uses. */
  name: string;
  /** The JSON type written for the field. */
  schemaType: string;
  /** The purpose the field gets, for example `items`. */
  purpose: string;
  /** Whether the field belongs to each item of the items array (`cursor_item_id`) and not to the response. */
  isItemField: boolean;
}
