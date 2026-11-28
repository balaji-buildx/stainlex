/**
 * One part of a recorded `multipart/form-data` body, parsed, so a comparison never sees the
 * boundary (F15, task 69).
 */
export interface IRecordedPart {
  /** The form field name. */
  name: string;
  /** The part's filename, or `null` for a text field. */
  fileName: string | null;
  /** The part's media type, or `null` for a text field. */
  type: string | null;
  /** The part's content, as UTF-8 text. */
  text: string;
}
