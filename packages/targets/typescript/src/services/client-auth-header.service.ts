import {
  type ICasingModel,
  type IClientModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { selectHelpersBody } from '../constants/select-helpers-body.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { ICredentialReference } from '../interfaces/i-credential-reference.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * What the client says about basic credentials sent unencoded: the SDK writes `username:password` as
 * given, and the `Headers` constructor rejects a character outside Latin-1 when the request is
 * sent. Stainless's behaviour for such a credential is UNCONFIRMED (D38), so stainlex neither
 * encodes nor checks it, and says so here.
 */
const unencodedBasicDocComment =
  'The credentials the client sends. `disable_base64` sends the basic pair as `username:password`, unencoded: a character outside Latin-1 makes the request fail when it is sent.';

/** What `authHeaders` says it returns. */
const authHeadersDocComment =
  "The credentials a request carries: each security scheme's headers, merged in scheme order.";

/** What `authQuery` says it returns. */
const authQueryDocComment =
  'The credentials a request carries in its query: each API key the client sends as a query parameter.';

/** What `#selectHelpers` says it does. */
const selectHelpersDocComment =
  "The helpers of the security schemes whose credentials a request carries. Without `__security`, every scheme's. With it, the first alternative, in listed order, whose client options are all set; `{}` picks none. A scheme the client does not have is never set.\n\n@throws when no alternative's options are all set, naming the options that would satisfy each, before anything is sent.";

/**
 * `validateHeaders`, which runs on a request's merged headers before it is sent. It checks nothing
 * until F11 decides which credentials a request must carry.
 */
const validateHeadersMember = [
  '/**',
  ' * Checks the merged headers of a request before it is sent. No credential is required yet.',
  ' */',
  'protected validateHeaders(_headers: NullableHeaders): void {',
  '// Nothing is checked until credentials are required (F11).',
  '}',
].join('\n');

/** The parameters and return type `authHeaders` and every scheme's helper share, after the name. */
const authMemberSignature = '(opts: FinalRequestOptions): Promise<NullableHeaders | undefined>';

/** The characters a template literal reads as code: a backslash, a backtick and `${`. */
const templateSpecialPattern = /[\\`]|\$\{/g;

/**
 * Writes the client's authentication into the client base template (F11, N9, protocol X2): the
 * `authMembers` slot's `validateHeaders`, `authHeaders`, `authQuery`, one helper per scheme that
 * sends a header and, under per-endpoint security, `#selectHelpers`; the `authQuery` slot, which
 * lays the query credentials into the request's query; the `authFields` slot, the fields the
 * credentials need, and the `authReplay` slot, the 401 replay, both empty until protocol task 45.
 * `SecurityRequirementService` writes each method's `__security`.
 *
 * @remarks
 * The single owner of the `authMembers`, `authQuery`, `authFields` and `authReplay` fills (CP2):
 * further credential kinds extend this writer, and no other writer fills those slots. Each helper is
 * `protected async <scheme>Auth(opts)`, named by `TypeScriptNamingService.toAuthHelperName` (ruling
 * OD-5); each `__security` key is the plain camelCased scheme name (protocol X2). Without
 * per-endpoint security or an OAuth2 client-credentials scheme the members keep their M1b form, so a
 * legacy SDK's `client.ts` does not move (Review Focus 4). A digest scheme writes nothing.
 */
export class ClientAuthHeaderService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases the option names the credentials are read from, and the
   *   scheme names the helpers and the `__security` keys take.
   * @param sourceFileRendererService - renders the members' doc comments.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client, casing } = model;
    const hasQueryScheme = client.securitySchemes.some((scheme) => this.isQueryScheme(scheme));
    return [
      { slot: ClientBaseSlot.authMembers, code: this.renderAuthMembers(client, casing) },
      {
        slot: ClientBaseSlot.authQuery,
        code: hasQueryScheme
          ? '(await this.authQuery(options).then((authQuery) => authQuery && { ...authQuery, ...this.defaultQuery(), ...options.query })) ??'
          : '',
      },
      // An OAuth2 client-credentials scheme's token manager and sent-token record, and its 401
      // replay branch, go here from protocol task 45; every such scheme is refused until then.
      { slot: ClientBaseSlot.authFields, code: '' },
      { slot: ClientBaseSlot.authReplay, code: '' },
    ];
  }

  /**
   * Writes the `authMembers` fill: `validateHeaders`, `authHeaders`, `authQuery` when a scheme sends
   * its key in the query, one helper per scheme that sends a header, and, under per-endpoint
   * security, `#selectHelpers`, which both `authHeaders` and `authQuery` send through.
   *
   * @remarks
   * Per-endpoint security or an OAuth2 client-credentials scheme writes `#selectHelpers`
   * (`isSelectionWritten`), so an older-edition client with neither ignores `__security`, which
   * nothing passes it. An OAuth2 token request passes `__security: {}` under every edition (protocol
   * task 44). Its OAuth2 helper is written from protocol task 45; until then such a scheme is refused
   * as `oauth2ClientCredentials`, so the widened condition has no writable case yet.
   *
   * @param client - the client model, whose schemes and options supply the credentials.
   * @param casing - the SDK model's casing.
   * @returns the members, separated by blank lines.
   */
  renderAuthMembers(client: IClientModel, casing: ICasingModel): string {
    const schemes = client.securitySchemes.filter(({ kind }) => kind !== SecuritySchemeKind.digest);
    const headerSchemes = schemes.filter((scheme) => !this.isQueryScheme(scheme));
    const querySchemes = schemes.filter((scheme) => this.isQueryScheme(scheme));
    return [
      validateHeadersMember,
      this.buildAuthHeadersMember(client, headerSchemes, casing),
      ...(querySchemes.length === 0
        ? []
        : [this.buildAuthQueryMember(client, querySchemes, casing)]),
      ...headerSchemes.map((scheme) => this.buildSchemeMember(client, scheme, casing)),
      ...(this.isSelectionWritten(client)
        ? [this.buildSelectHelpersMember(client, schemes, casing)]
        : []),
    ].join('\n\n');
  }

  /**
   * Whether the client routes its credentials through `#selectHelpers`, and so honours `__security`:
   * under per-endpoint security, or when it has an OAuth2 client-credentials scheme, whose token
   * request sends `__security: {}` so that it carries none of the client's other credentials and never
   * asks for a token itself (protocol task 44, task 42 review minor 5). Without either, the members
   * keep their M1b form.
   */
  private isSelectionWritten(client: IClientModel): boolean {
    return (
      client.isPerEndpointSecurity ||
      client.securitySchemes.some(
        ({ kind, tokenUrl }) => kind === SecuritySchemeKind.oauth2 && tokenUrl !== null,
      )
    );
  }

  /** Whether a scheme sends its credential in the query: an API key `in: query`. */
  private isQueryScheme(scheme: ISecuritySchemeModel): boolean {
    return (
      scheme.kind === SecuritySchemeKind.apiKey && scheme.apiKeyLocation === ParameterLocation.query
    );
  }

  /**
   * Writes `authHeaders`, which merges the headers of every scheme's helper, later winning, or under
   * per-endpoint security or with an OAuth2 client-credentials scheme of the helpers `#selectHelpers`
   * picks. Under `disable_base64` its doc comment says how an unencoded basic pair fails.
   */
  private buildAuthHeadersMember(
    client: IClientModel,
    schemes: readonly ISecuritySchemeModel[],
    casing: ICasingModel,
  ): string {
    const hasUnencodedBasic = client.securitySchemes.some(
      ({ kind, isBase64Disabled }) => kind === SecuritySchemeKind.basic && isBase64Disabled,
    );
    const docComment = hasUnencodedBasic ? unencodedBasicDocComment : authHeadersDocComment;
    const helperNames = schemes.map(({ name }) =>
      this.typeScriptNamingService.toAuthHelperName(name, casing),
    );
    const helperCalls = this.isSelectionWritten(client)
      ? helperNames.map(
          (helper) => `helpers.includes('${helper}') ? await this.${helper}(opts) : undefined`,
        )
      : helperNames.map((helper) => `await this.${helper}(opts)`);
    const selection = this.renderSelection(client, helperNames.length > 0);
    return `${this.sourceFileRendererService.renderDocComment(docComment)}protected async authHeaders${authMemberSignature} {\n${selection}return buildHeaders([${helperCalls.join(', ')}]);\n}`;
  }

  /**
   * Writes `authQuery`, which returns each query API key as `{ <name>: <option> }`, left out when
   * its option is `null` or, under per-endpoint security, when `#selectHelpers` does not pick its
   * scheme. The reference SDK has no such member (raw 09 §14), so its form is UNCONFIRMED.
   */
  private buildAuthQueryMember(
    client: IClientModel,
    schemes: readonly ISecuritySchemeModel[],
    casing: ICasingModel,
  ): string {
    const entries = schemes.map((scheme) => {
      const key = this.resolveCredential(client, scheme, CredentialRole.value, casing);
      const entry = `${this.typeScriptNamingService.toPropertyKey(scheme.apiKeyName ?? scheme.name)}: ${key.reference}`;
      const conditions = [
        ...(this.isSelectionWritten(client)
          ? [
              `helpers.includes('${this.typeScriptNamingService.toAuthHelperName(scheme.name, casing)}')`,
            ]
          : []),
        ...(key.isRequired ? [] : [`${key.reference} !== null`]),
      ];
      return conditions.length === 0
        ? entry
        : `...(${conditions.join(' && ')} ? { ${entry} } : {})`;
    });
    return `${this.sourceFileRendererService.renderDocComment(authQueryDocComment)}protected async authQuery(opts: FinalRequestOptions): Promise<Record<string, string> | undefined> {\n${this.renderSelection(client, true)}return { ${entries.join(', ')} };\n}`;
  }

  /**
   * Writes the statement that picks a request's schemes under per-endpoint security: `const helpers
   * = this.#selectHelpers(opts);`, or the bare call when nothing reads the helpers, so an
   * unsatisfiable requirement still throws. Nothing without per-endpoint security.
   */
  private renderSelection(client: IClientModel, isRead: boolean): string {
    if (!this.isSelectionWritten(client)) {
      return '';
    }
    return isRead ? 'const helpers = this.#selectHelpers(opts);\n' : 'this.#selectHelpers(opts);\n';
  }

  /**
   * Writes `#selectHelpers`: its table of the client's schemes by `__security` key, each with its
   * helper and whether each of its options is set (`true` for a required one), then the fixed
   * selection.
   */
  private buildSelectHelpersMember(
    client: IClientModel,
    schemes: readonly ISecuritySchemeModel[],
    casing: ICasingModel,
  ): string {
    const rows = schemes.map((scheme) => {
      const helper = this.typeScriptNamingService.toAuthHelperName(scheme.name, casing);
      const options = this.listCredentials(client, scheme, casing).map(
        ({ optionName, reference, isRequired }) =>
          `${optionName}: ${isRequired ? 'true' : `${reference} !== null`}`,
      );
      return `${this.typeScriptNamingService.toSecurityRequirementKey(scheme.name, casing)}: { helper: '${helper}', options: { ${options.join(', ')} } },`;
    });
    const throwStatement = `throw new Errors.${client.className}Error(\`No credentials for this request: set \${choices.join(', or ')}.\`);`;
    return `${this.sourceFileRendererService.renderDocComment(selectHelpersDocComment)}#selectHelpers(opts: FinalRequestOptions): readonly string[] {\nconst schemes: Record<string, { helper: string; options: Record<string, boolean> } | undefined> = {\n${rows.join('\n')}\n};\n${selectHelpersBody}\n${throwStatement}\n}`;
  }

  /** Lists the credentials one scheme is made of: the username and password of basic, else its value. */
  private listCredentials(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): ICredentialReference[] {
    const roles =
      scheme.kind === SecuritySchemeKind.basic
        ? [CredentialRole.username, CredentialRole.password]
        : [CredentialRole.value];
    return roles.map((role) => this.resolveCredential(client, scheme, role, casing));
  }

  /**
   * Writes one scheme's helper, named after the scheme, which returns the header it sends.
   */
  private buildSchemeMember(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    const docComment = this.sourceFileRendererService.renderDocComment(
      `The headers the \`${scheme.name}\` security scheme sends.`,
    );
    const helperName = this.typeScriptNamingService.toAuthHelperName(scheme.name, casing);
    return `${docComment}protected async ${helperName}${authMemberSignature} {\nreturn buildHeaders([{ ${this.renderAuthHeader(client, scheme, casing)} }]);\n}`;
  }

  /**
   * Writes the header one security scheme sends, from the options that supply its credentials: a
   * bearer token, or an OAuth2 token with no token URL, as `Authorization: <keyword> <value>`, basic
   * credentials as `<keyword> base64(username:password)` (unencoded under `disable_base64`), and an
   * API key in the header it names (F11 target contract 1 to 3). An optional credential that is
   * `null` sends no header.
   */
  private renderAuthHeader(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    const isBearerToken =
      scheme.kind === SecuritySchemeKind.bearer ||
      (scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl === null);
    if (isBearerToken) {
      return this.renderBearerHeader(client, scheme, casing);
    }
    if (scheme.kind === SecuritySchemeKind.basic) {
      return this.renderBasicHeader(client, scheme, casing);
    }
    if (
      scheme.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyName !== null &&
      scheme.apiKeyLocation === ParameterLocation.header
    ) {
      const key = this.resolveCredential(client, scheme, CredentialRole.value, casing);
      return `${JSON.stringify(scheme.apiKeyName)}: ${key.reference}`;
    }
    throw new UnwritableSdkModelException(
      typescriptTarget,
      `security scheme ${scheme.name}`,
      `${scheme.kind} credentials are not written yet`,
    );
  }

  /** Writes `Authorization: <keyword> <token>`, the keyword being `Bearer` unless replaced. */
  private renderBearerHeader(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    const token = this.resolveCredential(client, scheme, CredentialRole.value, casing);
    const keyword = this.escapeKeyword(scheme.authKeyword ?? 'Bearer');
    return this.renderHeaderEntry(
      'Authorization',
      [token],
      `\`${keyword} \${${token.reference}}\``,
    );
  }

  /**
   * Writes `Authorization: <keyword> base64(username:password)`, the keyword being `Basic` unless
   * replaced, and the pair left unencoded under `disable_base64`. An unencoded pair with a
   * character outside Latin-1 makes `Headers` throw when the request is sent; the generated
   * `authHeaders` documents that (UNCONFIRMED against Stainless, D38), and nothing here checks it.
   */
  private renderBasicHeader(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    const username = this.resolveCredential(client, scheme, CredentialRole.username, casing);
    const password = this.resolveCredential(client, scheme, CredentialRole.password, casing);
    const keyword = this.escapeKeyword(scheme.authKeyword ?? 'Basic');
    const pair = `\${${username.reference}}:\${${password.reference}}`;
    const credentials = scheme.isBase64Disabled ? pair : `\${toBase64(\`${pair}\`)}`;
    return this.renderHeaderEntry(
      'Authorization',
      [username, password],
      `\`${keyword} ${credentials}\``,
    );
  }

  /** Escapes what a template literal reads as code, in a keyword the config chose. */
  private escapeKeyword(keyword: string): string {
    return keyword.replace(templateSpecialPattern, '\\$&');
  }

  /**
   * Finds the option that supplies one role of a scheme's credentials, and how the client reads it.
   */
  private resolveCredential(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    role: CredentialRole,
    casing: ICasingModel,
  ): ICredentialReference {
    const option = client.options.find(
      (candidate) =>
        candidate.securitySchemeName === scheme.name && candidate.credentialRole === role,
    );
    if (option === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `security scheme ${scheme.name}`,
        `no option supplies its ${role} credential`,
      );
    }
    const optionName = this.typeScriptNamingService.toOptionName(option, casing);
    return { optionName, reference: `this.${optionName}`, isRequired: option.isRequired };
  }

  /**
   * Writes the header of one scheme's helper, which is left unset when an optional credential it is
   * made of is `null`.
   */
  private renderHeaderEntry(
    name: string,
    credentials: readonly ICredentialReference[],
    value: string,
  ): string {
    const unset = credentials
      .filter(({ isRequired }) => !isRequired)
      .map(({ reference }) => `${reference} === null`);
    return unset.length === 0
      ? `${name}: ${value}`
      : `${name}: ${unset.join(' || ')} ? undefined : ${value}`;
  }
}
