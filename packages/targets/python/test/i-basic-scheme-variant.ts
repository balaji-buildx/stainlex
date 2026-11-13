/**
 * What a test changes of the basic scheme it builds from the `auth-legacy` bearer scheme: the keyword
 * that replaces `Basic` and whether the credentials are sent unencoded (`x-stainless-auth`).
 */
export interface IBasicSchemeVariant {
  /** The `Authorization` prefix, or `null` for `Basic`. */
  authKeyword: string | null;
  /** `disable_base64`: the `username:password` pair is sent as it is. */
  isBase64Disabled: boolean;
}
