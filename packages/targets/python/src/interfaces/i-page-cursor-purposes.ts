/**
 * The two purposes that make one cursor of a pagination scheme: where it is sent and where it is read.
 */
export interface IPageCursorPurposes {
  /** The purpose of the request parameter the cursor is sent as. */
  param: string;
  /** The purpose of the field the cursor is read from. */
  field: string;
}
