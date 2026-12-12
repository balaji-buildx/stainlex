/**
 * The HTTP metadata an R2 object is stored with (F48, M16 appendix §A.3, facts G9): only the member the report store
 * sets.
 */
export interface IR2HttpMetadata {
  /** The object's media type, served as its `Content-Type`. */
  contentType: string;
}
