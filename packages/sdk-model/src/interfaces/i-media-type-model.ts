/**
 * One media type a method's request body or success response may be sent as (F8).
 */
export interface IMediaTypeModel {
  /** The media type, for example `multipart/form-data`. */
  mediaType: string;
  /**
   * The targets that do not use it, from its `x-stainless-only` (every target it does not list), in
   * the config reference's language order, `node` read as `typescript`; empty when it has none.
   */
  excludedTargets: readonly string[];
}
