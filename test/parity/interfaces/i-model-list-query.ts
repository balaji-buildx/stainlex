/**
 * The query parameters of `models.list` the cases send, spelt as both SDKs take them.
 */
export interface IModelListQuery {
  /** The page size. */
  limit?: number;
  /** The cursor after which the page starts. */
  after_id?: string;
}
