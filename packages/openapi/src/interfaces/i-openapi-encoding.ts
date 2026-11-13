/**
 * One entry of a media type's `encoding` map: what a multipart body says of one of its parts.
 */
export interface IOpenApiEncoding {
  /** The media type the part is sent as, such as `application/json`. */
  contentType?: string;
}
