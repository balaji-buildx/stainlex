/**
 * How a v2 params struct sends its fields, which decides its tags and its methods. A struct has one:
 * a method mixing a body with query parameters is refused, because no pin shows one (no H or A
 * JSON params struct carries both `json:"x"` and `query:"x"` fields).
 */
export enum GoParamsEncoding {
  /** A JSON body: `json:"x"` tags, `MarshalJSON` and `UnmarshalJSON` (H:volume.go:151-169@8dd4897). */
  json = 'json',
  /** The query string: `query:"x" json:"-"` tags and `URLQuery()` (H:volume.go:171-183@8dd4897). */
  query = 'query',
  /** A `multipart/form-data` body: `json:"x"` tags and `MarshalMultipart()` (H:build.go:245-295@8dd4897). */
  multipart = 'multipart',
  /**
   * Header fields alone: no encoding method, and the method sends `nil` in the struct's place
   * (`BetaFileDeleteParams`, A:betafile.go:229-233@80df704).
   */
  headers = 'headers',
}
