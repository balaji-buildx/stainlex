import {
  type ICasingModel,
  type IClientModel,
  type ISecuritySchemeModel,
  CredentialRole,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import type { IClientCredentialsScheme } from '../interfaces/i-client-credentials-scheme.js';
import type { ICredentialReference } from '../interfaces/i-credential-reference.js';
import type { CredentialReferenceService } from './credential-reference.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** What `#tokenInvalidators` says it holds. */
const tokenInvalidatorsDocComment =
  'For each call that sent an OAuth2 token, how to discard the token its latest attempt sent, so a\n401 can stop it being reused. The calls are the keys, so a finished call holds nothing.';

/** What `#replayedCalls` says it holds. */
const replayedCallsDocComment =
  'The calls already replayed after a 401, each of which is replayed at most once.';

/**
 * What `replayWithFreshToken` says it does. Whether a failure of the replay is retried under the
 * call's remaining retries is UNCONFIRMED (ruling OD-37 keeps them).
 */
const replayDocComment =
  "Sends a call again at once after a 401 rejected the OAuth2 token it sent: the token is discarded,\nif it is still the cached one, so the replay is sent with a fresh one.\n\nThe replay is not a retry: it waits for nothing and leaves the retries remaining as they were, so\nit sends the same idempotency key and `X-Stainless-Retry-Count` as the rejected attempt. A call is\nreplayed once, so a second 401 is thrown as `AuthenticationError`. Whether a failure of the replay\nis then retried under the remaining retries, as here, is UNCONFIRMED.\n\n@returns the replay's outcome, or `undefined` when the call sent no OAuth2 token or was replayed\n  already.";

/** `replayWithFreshToken`'s code, after its doc comment: the same in every OAuth2 SDK. */
const replayMemberCode = [
  'private async replayWithFreshToken(',
  'options: FinalRequestOptions,',
  'retriesRemaining: number,',
  'response: Response,',
  '): Promise<APIResponseProps | undefined> {',
  'const invalidateToken = this.#tokenInvalidators.get(options);',
  'if (invalidateToken === undefined || this.#replayedCalls.has(options)) {',
  'return undefined;',
  '}',
  'this.#replayedCalls.add(options);',
  'invalidateToken();',
  '// Nothing is read from a response that is replayed.',
  'await response.body?.cancel().catch(() => undefined);',
  'return this.makeRequest(options, retriesRemaining);',
  '}',
].join('\n');

/** The `authReplay` fill: `makeRequest`'s branch that replays a call after a 401. */
const replayBranch = [
  'if (response.status === 401) {',
  'const replayed = await this.replayWithFreshToken(options, retriesLeft, response);',
  'if (replayed !== undefined) {',
  'return replayed;',
  '}',
  '}',
].join('\n');

/**
 * Writes what an OAuth2 client-credentials scheme adds to the client (F11 contract 6, protocol task
 * 45): one token manager per scheme and the record of the tokens calls sent (`authFields`), the
 * scheme's helper, `replayWithFreshToken`, and the 401 branch of `makeRequest` (`authReplay`).
 *
 * @remarks
 * Split out of `ClientAuthHeaderService`, which would pass 300 counted lines, as task 43 split
 * `SecurityRequirementService`. That service stays the single writer of the slots (CP2) and asks
 * this one for their text. A client with no such scheme gets none of it, so its `client.ts` does
 * not move (task 44 review I1). The token request itself goes through the client pipeline (ruling
 * OD-37, UNCONFIRMED).
 */
export class OAuthClientCredentialsService {
  /**
   * @param typeScriptNamingService - names each scheme's helper and `__security` key.
   * @param credentialReferenceService - finds the options the client id and secret are read from.
   * @param sourceFileRendererService - renders the members' doc comments.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly credentialReferenceService: CredentialReferenceService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /**
   * Writes the `authFields` fill: `#tokenInvalidators`, `#replayedCalls` and one
   * `#<key>Tokens` manager per scheme, each built lazily from the client's options.
   *
   * @param client - the client model.
   * @param casing - the SDK model's casing.
   * @returns the fields, or `''` when no scheme has a token URL.
   */
  renderFields(client: IClientModel, casing: ICasingModel): string {
    const schemes = this.listSchemes(client, casing);
    if (schemes.length === 0) {
      return '';
    }
    return [
      `${this.sourceFileRendererService.renderDocComment(tokenInvalidatorsDocComment)}#tokenInvalidators = new WeakMap<FinalRequestOptions, () => void>();`,
      `${this.sourceFileRendererService.renderDocComment(replayedCallsDocComment)}#replayedCalls = new WeakSet<FinalRequestOptions>();`,
      ...schemes.map((scheme) => this.buildTokenManagerField(scheme)),
    ].join('\n');
  }

  /**
   * Writes the `authReplay` fill, the 401 branch of `makeRequest`.
   *
   * @param client - the client model.
   * @returns the branch, or `''` when no scheme has a token URL.
   */
  renderReplay(client: IClientModel): string {
    return client.securitySchemes.some((scheme) => this.isClientCredentialsScheme(scheme))
      ? replayBranch
      : '';
  }

  /**
   * Writes the `authMembers` this adds: each scheme's helper, then `replayWithFreshToken`, which
   * the `authReplay` branch calls.
   *
   * @param client - the client model.
   * @param casing - the SDK model's casing.
   * @returns the members, each with its doc comment; none when no scheme has a token URL.
   */
  renderMembers(client: IClientModel, casing: ICasingModel): string[] {
    const schemes = this.listSchemes(client, casing);
    if (schemes.length === 0) {
      return [];
    }
    return [
      ...schemes.map((scheme) => this.renderHelper(scheme, client.isPerEndpointSecurity)),
      `${this.sourceFileRendererService.renderDocComment(replayDocComment)}${replayMemberCode}`,
    ];
  }

  /** Whether a scheme is OAuth2 with a client-credentials token URL. */
  private isClientCredentialsScheme(scheme: ISecuritySchemeModel): boolean {
    return scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl !== null;
  }

  /**
   * Resolves each OAuth2 client-credentials scheme: its helper, its `__security` key, its
   * `Authorization` keyword and the options its credentials are read from.
   */
  private listSchemes(client: IClientModel, casing: ICasingModel): IClientCredentialsScheme[] {
    return client.securitySchemes.flatMap((scheme) =>
      scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl !== null
        ? [this.resolveScheme(client, scheme, scheme.tokenUrl, casing)]
        : [],
    );
  }

  /** Resolves one OAuth2 scheme whose token URL is `tokenUrl`. */
  private resolveScheme(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    tokenUrl: string,
    casing: ICasingModel,
  ): IClientCredentialsScheme {
    const { credentialReferenceService, typeScriptNamingService } = this;
    return {
      schemeName: scheme.name,
      tokenUrl,
      helperName: typeScriptNamingService.toAuthHelperName(scheme.name, casing),
      requirementKey: typeScriptNamingService.toSecurityRequirementKey(scheme.name, casing),
      authorizationKeyword: credentialReferenceService.resolveKeyword(scheme, 'Bearer'),
      rootScopes: scheme.rootScopes,
      clientId: credentialReferenceService.resolveCredential(
        client,
        scheme,
        CredentialRole.clientId,
        casing,
      ),
      clientSecret: credentialReferenceService.resolveCredential(
        client,
        scheme,
        CredentialRole.clientSecret,
        casing,
      ),
    };
  }

  /**
   * Writes one scheme's helper, which sends `Authorization: <keyword> <token>` with a token for the
   * request's scopes and records how to discard it, or nothing while an optional client id or
   * secret is unset (F11 contract 6).
   *
   * @remarks
   * Under per-endpoint security the scopes are those the alternative `#selectHelpers` picks asks
   * of the scheme, and the root list's for a request without `__security` (UNCONFIRMED). Without
   * it they are the root list's, written as a constant: only a token request's `__security: {}`
   * reaches `#selectHelpers` then, and it picks no helper.
   *
   * @param scheme - the scheme, resolved.
   * @param isPerEndpointSecurity - whether each method writes its `__security`.
   * @returns the member, with its doc comment.
   */
  private renderHelper(scheme: IClientCredentialsScheme, isPerEndpointSecurity: boolean): string {
    const unset = this.listUnsetChecks(scheme);
    const docComment = this.sourceFileRendererService.renderDocComment(
      `The headers the \`${scheme.schemeName}\` security scheme sends: an \`Authorization\` header with an\nOAuth2 client-credentials token for the scopes the request asks of the scheme. Nothing when an\noptional client id or secret is unset. The token sent is recorded, so a 401 can discard it\nbefore the request is replayed.`,
    );
    const guard = unset.length === 0 ? '' : `if (${unset}) {\nreturn undefined;\n}\n`;
    const tokens = `this.#${scheme.requirementKey}Tokens`;
    const rootScopes = `[${scheme.rootScopes.map((scope) => JSON.stringify(scope)).join(', ')}]`;
    const tokenRequest = isPerEndpointSecurity
      ? `const requirement = opts.__security === undefined ? ${rootScopes} : this.#selectHelpers(opts).get('${scheme.helperName}');\nconst token = await ${tokens}.getToken(typeof requirement === 'object' ? requirement : []);`
      : `const token = await ${tokens}.getToken(${rootScopes});`;
    return `${docComment}protected async ${scheme.helperName}(opts: FinalRequestOptions): Promise<NullableHeaders | undefined> {\n${guard}${tokenRequest}\nthis.#tokenInvalidators.set(opts, () => {\n${tokens}.invalidate(token);\n});\nreturn buildHeaders([{ Authorization: \`${scheme.authorizationKeyword} \${token}\` }]);\n}`;
  }

  /**
   * Writes one scheme's token manager field, whose credentials are read when a token is requested,
   * so a `withOptions` copy fetches its own tokens with its own options.
   */
  private buildTokenManagerField(scheme: IClientCredentialsScheme): string {
    const docComment = this.sourceFileRendererService.renderDocComment(
      `The OAuth2 client-credentials tokens of the \`${scheme.schemeName}\` security scheme. Each client has its\nown, so a \`withOptions\` copy fetches its own tokens.`,
    );
    const unset = this.listUnsetChecks(scheme);
    const credentials = `{ tokenURL: ${JSON.stringify(scheme.tokenUrl)}, clientID: ${scheme.clientId.reference}, clientSecret: ${scheme.clientSecret.reference} }`;
    const factory =
      unset.length === 0 ? `() => (${credentials})` : `() =>\n${unset} ? null : ${credentials},\n`;
    return `${docComment}#${scheme.requirementKey}Tokens = new ClientCredentialsTokenManager(this, ${factory});`;
  }

  /** Writes `<option> === null` for each optional credential, joined by `||`, or `''` for none. */
  private listUnsetChecks(scheme: IClientCredentialsScheme): string {
    const credentials: readonly ICredentialReference[] = [scheme.clientId, scheme.clientSecret];
    return credentials
      .filter(({ isRequired }) => !isRequired)
      .map(({ reference }) => `${reference} === null`)
      .join(' || ');
  }
}
