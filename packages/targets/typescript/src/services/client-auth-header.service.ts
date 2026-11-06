import {
  type ICasingModel,
  type IClientModel,
  type ISecuritySchemeModel,
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ICredentialReference } from '../interfaces/i-credential-reference.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * What the client says about basic credentials sent unencoded: the SDK writes `username:password` as
 * given, and the `Headers` constructor rejects a character outside Latin-1 when the request is
 * sent. Stainless's behaviour for such a credential is UNCONFIRMED (D38), so stainlex neither
 * encodes nor checks it, and says so here.
 */
const unencodedBasicDocComment =
  'The credentials the client sends. `disable_base64` sends the basic pair as `username:password`, unencoded: a character outside Latin-1 makes the request fail when it is sent.';

/** The characters a template literal reads as code: a backslash, a backtick and `${`. */
const templateSpecialPattern = /[\\`]|\$\{/g;

/**
 * Writes the client's authentication members: `authHeaders()`, the credentials each security
 * scheme sends (F11).
 *
 * @remarks
 * The single owner of the generated client's auth members, split out of `ClientClassService` so the
 * template's slot fill and further credential kinds extend it without touching the client class.
 */
export class ClientAuthHeaderService {
  /**
   * @param typeScriptNamingService - cases the option names the credentials are read from.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Writes `authHeaders()`: the credentials each security scheme sends (F11).
   */
  buildAuthHeadersMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember {
    const entries = client.securitySchemes
      .filter(({ kind }) => kind !== SecuritySchemeKind.digest)
      .map((scheme) => this.renderAuthHeader(client, scheme, casing));
    const hasUnencodedBasic = client.securitySchemes.some(
      ({ kind, isBase64Disabled }) => kind === SecuritySchemeKind.basic && isBase64Disabled,
    );
    return {
      docComment: hasUnencodedBasic ? unencodedBasicDocComment : null,
      code: `protected authHeaders(): HeadersLike {\nreturn { ${entries.join(', ')} };\n}`,
    };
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
   * `authHeaders()` documents that (UNCONFIRMED against Stainless, D38), and nothing here checks it.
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
   * Writes one header of `authHeaders()`, which is left unset when an optional credential it is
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
