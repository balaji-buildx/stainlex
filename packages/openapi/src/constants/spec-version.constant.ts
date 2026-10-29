/**
 * Matches a supported `openapi` field: `3.0.x` or `3.1.x`, with an optional pre-release tag. The
 * first capture is the minor version.
 */
export const supportedOpenapiVersion = /^3\.([01])\.\d+(?:-[\w.]+)?$/;

/**
 * Matches a `swagger` field that names Swagger 2, which is `2.0` and, once YAML has read an
 * unquoted `2.0` as a number, `2`.
 */
export const swaggerTwoVersion = /^2(?:\.\d+)*$/;

/**
 * Matches a reference to a remote document, which stainlex never fetches (P8).
 */
export const remoteReference = /^https?:\/\//i;
