import {
  type ISecuritySchemeModel,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

/**
 * An HTTP header name: one RFC 9110 §5.6.2 token, a run of letters, digits and
 * ``!#$%&'*+-.^_`|~``. The reference runtime's `buildHeaders` throws on any other name
 * (`openai-node-7.0.0 src/internal/headers.ts:15,78-80`), so a cookie key named otherwise is refused
 * at generate time (F11, M5c task 509).
 *
 * @remarks
 * The same token as `@stainlex/config`'s `headerNamePattern`, which this package does not depend on
 * at run time.
 */
export const httpTokenPattern = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/**
 * Names the header an API-key scheme writes its credential to: the `name` of a key `in: header`,
 * or of a key `in: cookie`, whose cookie name the SDK sends as a request header with no prefix
 * (F11, M5c task 509). The one bannered, bot-authored source writes `cookieAuth` as
 * `buildHeaders([{ 'better-auth.session_token': this.sessionToken }])`
 * (`promptingcompany/sdk-typescript` `client.ts:375-380@37288de`, introduced by bot commit
 * `67eb1ec`); whether a `Cookie` header is also sent is UNCONFIRMED, so none is.
 *
 * @param scheme - the scheme.
 * @returns the header name as the scheme writes it, or `null` for a scheme that writes none: any
 *   other kind, and an API key in the query.
 */
export const toApiKeyHeaderName = (scheme: ISecuritySchemeModel): string | null => {
  const { kind, apiKeyName, apiKeyLocation } = scheme;
  const isHeaderLocation =
    apiKeyLocation === ParameterLocation.header || apiKeyLocation === ParameterLocation.cookie;
  return kind === SecuritySchemeKind.apiKey && isHeaderLocation ? apiKeyName : null;
};
