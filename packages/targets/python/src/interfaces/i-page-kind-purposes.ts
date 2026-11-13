/**
 * The purposes of one pagination kind that has an observed Python page.
 */
export interface IPageKindPurposes {
  /** The purposes a response field of the scheme may have. */
  response: readonly string[];
  /** The purposes a request field of the scheme may have. */
  request: readonly string[];
  /** The next cursor's request-parameter purpose, then its field's, or `null` for a page with none. */
  next: readonly string[] | null;
  /** The previous cursor's request-parameter purpose, then its field's, or `null` for a page with none. */
  previous: readonly string[] | null;
}
