/**
 * How a security scheme attaches a credential to a request (F11 target contract).
 *
 * @remarks
 * Only the schemes the spec's typed subset describes are modelled. Digest, `openIdConnect` and
 * other HTTP schemes have no kind yet, so a scheme of that sort is left out of the SDK model.
 */
export enum SecuritySchemeKind {
  /** `type: http`, `scheme: bearer`: `Authorization: Bearer <value>`. */
  bearer = 'bearer',
  /** `type: http`, `scheme: basic`: `Authorization: Basic base64(username:password)`. */
  basic = 'basic',
  /** `type: apiKey`: the value in the header, query parameter or cookie the scheme names. */
  apiKey = 'apiKey',
  /** `type: oauth2`. Only client credentials generate code (F11); flows are not modelled in M0. */
  oauth2 = 'oauth2',
}
