/**
 * A value the next page is requested with: what to read it from, and the request parameter it is sent
 * as.
 */
export interface IPythonPageCursor {
  /** The request parameter the value is sent as, spelled as on the wire (`after_id`). */
  paramName: string;
  /** The Python member the value is read from: a field of the page, or an attribute of an item. */
  memberName: string;
}
