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
 * Writes the client's authentication members into the client base template's `authMembers` slot
 * (F11, N9, protocol X2): `validateHeaders`, `authHeaders`, and one helper per security scheme that
 * returns the headers the scheme sends.
 *
 * @remarks
 * The single owner of the `authMembers` fill (CP2): further credential kinds extend this writer, and
 * no other writer fills the slot. Each helper is `protected async <scheme>Auth(opts)`, named by
 * `TypeScriptNamingService.toAuthHelperName` (ruling OD-5),
 * and `authHeaders` merges the helpers' headers in scheme order. A digest scheme writes no helper.
 */
export class ClientAuthHeaderService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases the option names the credentials are read from, and the
   *   scheme names the helpers take.
   * @param sourceFileRendererService - renders the members' doc comments.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client, casing } = model;
    const schemes = client.securitySchemes.filter(({ kind }) => kind !== SecuritySchemeKind.digest);
    const members = [
      validateHeadersMember,
      this.buildAuthHeadersMember(client, schemes, casing),
      ...schemes.map((scheme) => this.buildSchemeMember(client, scheme, casing)),
    ];
    return [
      { slot: ClientBaseSlot.authMembers, code: members.join('\n\n') },
      { slot: ClientBaseSlot.authQuery, code: '' },
    ];
  }

  /**
   * Writes `authHeaders`, which merges the headers of every scheme's helper, later winning. Under
   * `disable_base64` its doc comment says how an unencoded basic pair fails.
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
    const helperCalls = schemes.map(
      ({ name }) =>
        `await this.${this.typeScriptNamingService.toAuthHelperName(name, casing)}(opts)`,
    );
    return `${this.sourceFileRendererService.renderDocComment(docComment)}protected async authHeaders${authMemberSignature} {\nreturn buildHeaders([${helperCalls.join(', ')}]);\n}`;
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
   * bearer token as `Authorization: <keyword> <value>`, basic credentials as `<keyword>
   * base64(username:password)` (unencoded under `disable_base64`), and an API key in the header it
   * names (F11 target contract 1 to 3). An optional credential that is `null` sends no header.
   */
  private renderAuthHeader(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    if (scheme.kind === SecuritySchemeKind.bearer) {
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
    return {
      reference: `this.${this.typeScriptNamingService.toOptionName(option, casing)}`,
      isRequired: option.isRequired,
    };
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
