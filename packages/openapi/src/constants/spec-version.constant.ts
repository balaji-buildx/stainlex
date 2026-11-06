/**
 * Matches a supported `openapi` field: `3.0.x` or `3.1.x`, with an optional pre-release tag. The
 * first capture is the minor version.
 */
export const supportedOpenapiVersion = /^3\.([01])\.\d+(?:-[\w.]+)?$/;

/**
 * Matches a supported OpenAPI 3.1 `openapi` field, the only version with a top-level `webhooks`
 * (F17): the document schema checks `webhooks` only there, and the normaliser reads it only there.
 */
export const openapi31Version = /^3\.1\.\d+(?:-[\w.]+)?$/;

/**
 * Matches a `swagger` field that names Swagger 2.0, which is `2.0` and, once YAML has read an
 * unquoted `2.0` as a number, `2`.
 */
export const swaggerTwoVersion = /^2(?:\.0)?$/;

/**
 * Matches a reference to a remote document, which stainlex never fetches (P8).
 */
export const remoteReference = /^https?:\/\//i;
