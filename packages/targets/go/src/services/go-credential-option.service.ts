import {
  type IClientModel,
  type IClientOptionModel,
  type ISecuritySchemeModel,
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoNamingService } from './go-naming.service.js';
import { toGoStringLiteral } from '../constants/go-string-literal.constant.js';

/** The scheme word of a bearer token when `x-stainless-auth` names none. */
const defaultBearerKeyword = 'Bearer';

/** The scheme word of basic credentials when `x-stainless-auth` names none. */
const defaultBasicKeyword = 'Basic';

/** What an option body's basic credentials encode to: the header its `basic` request holds. */
const bodyBasicHeader = (): string => 'basic.Header.Get("Authorization")';

/** What a `securitySchemes` row's basic credentials encode to, through `security.go`'s helper. */
const tableBasicHeader = (username: string, password: string): string =>
  `basicAuthorization(*r.${username}, *r.${password})`;

/**
 * Writes what each client option that supplies a credential does with its value: how its scheme
 * sends it with every request (F11).
 *
 * @remarks
 * Each shape cites the pinned Go SDK that shows it, and anything no pin shows is UNCONFIRMED:
 * - **Bearer** stores a `string` and sets `authorization` to `<keyword> <value>`
 *   (H:option/requestoption.go:270-275@8dd4897, A:option/requestoption.go:279-285@80df704). An
 *   OAuth2 scheme with no client-credentials token URL is sent its `value` option the same way
 *   (F11 contract 6).
 * - **API key in a header** stores a `string` and sets the header the scheme names
 *   (L:option/requestoption.go:276-282@008aeaf sends `Authorization`,
 *   A:option/requestoption.go:271-277@80df704 sends `X-Api-Key`). Neither pinned spec declares the
 *   scheme, so that the spelling is the scheme's `name` verbatim is UNCONFIRMED.
 * - **API key in the query** is a `PreRequestOptionFunc` that stores a `*string`, refuses an empty
 *   value, and sets the query parameter once a request exists
 *   (O:option/requestoption.go:269-281@f279718, a v1 SDK; no pinned v2 SDK has one, so the same
 *   shape on v2 is UNCONFIRMED).
 * - **Basic** stores `*string` username and password and, once both are set, sets `authorization`
 *   to `<keyword> base64(username:password)`, or to `<keyword> username:password` under
 *   `disable_base64` (F11 contract 3). No pinned Go SDK has one (UNCONFIRMED). The pointers let an
 *   empty password be a value.
 * - **OAuth2 client credentials** stores the client id; the client secret's option stores the
 *   secret and adds the middleware that sends the token, with a token manager of its own, so one
 *   manager serves each client (the generated `option/oauth.go` holds both, and lets the outermost middleware serve a call that applied the option more than once). No pinned
 *   Go SDK has one (UNCONFIRMED): it follows F11 contract 6.
 */
export class GoCredentialOptionService {
  /**
   * @param goNamingService - names the options' fields.
   */
  constructor(private readonly goNamingService: GoNamingService) {}

  /**
   * The Go type of the `RequestConfig` field an option's value is stored in.
   *
   * @param option - the client option.
   * @param client - the client model, for the option's scheme.
   * @returns `*string` for a query API key and for basic credentials, else `string`.
   */
  toConfigFieldType(option: IClientOptionModel, client: IClientModel): string {
    const scheme = this.findScheme(option, client);
    return this.isQueryKey(scheme) || scheme?.kind === SecuritySchemeKind.basic
      ? '*string'
      : 'string';
  }

  /**
   * Names the wrapper of an option's function: an option with no scheme, and a query API key, are
   * `PreRequestOptionFunc`s (L:option/requestoption.go:284-291@008aeaf,
   * O:option/requestoption.go:270@f279718); any other is a `RequestOptionFunc`.
   *
   * @param option - the client option.
   * @param client - the client model.
   * @returns the wrapper's name in `requestconfig`.
   */
  toWrapperName(option: IClientOptionModel, client: IClientModel): string {
    const scheme = this.findScheme(option, client);
    return scheme === undefined || this.isQueryKey(scheme)
      ? 'PreRequestOptionFunc'
      : 'RequestOptionFunc';
  }

  /**
   * The statements of an option's function: the store of its value, then what its scheme sends.
   *
   * @param option - the client option.
   * @param context - the SDK.
   * @returns the lines, tab-indented inside the wrapper's function, ending in its `return`.
   */
  buildOptionBody(option: IClientOptionModel, context: IGoSdkContext): string[] {
    const scheme = this.findScheme(option, context.model.client);
    const field = this.toField(option, context);
    if (scheme === undefined) {
      return [`\t\tr.${field} = value`, '\t\treturn nil'];
    }
    switch (scheme.kind) {
      case SecuritySchemeKind.apiKey:
        return this.buildApiKeyBody(scheme, field, context);
      case SecuritySchemeKind.basic:
        return this.buildBasicBody(scheme, option, context);
      case SecuritySchemeKind.oauth2:
        return scheme.tokenUrl === null
          ? this.buildBearerBody(scheme, field, context)
          : this.buildOAuthBody(scheme, option, context);
      case SecuritySchemeKind.bearer:
      case SecuritySchemeKind.digest:
        return this.buildBearerBody(scheme, field, context);
    }
  }

  /**
   * The statement that makes an OAuth2 client secret's option own a token manager, written above
   * its `return`.
   *
   * @param option - the client option.
   * @param client - the client model.
   * @returns the line, or `null` for any other option.
   */
  buildOptionPrelude(option: IClientOptionModel, client: IClientModel): string | null {
    const scheme = this.findScheme(option, client);
    return this.isClientSecret(option, scheme) ? '\ttokens := newTokenManager()' : null;
  }

  /**
   * One row of `securitySchemes` in `internal/requestconfig/security.go`, under per-endpoint
   * security: the scheme's name, the option functions that supply it (for the error that no
   * alternative is set), whether they are all set, the header or query parameter it is sent in,
   * and the value its option sent there (`toSentValue`, the formula of the option's own body).
   * When the scheme is not selected, `WithSecurity` removes only that value, so a declared
   * parameter or a caller's header of the same name is still sent, as TypeScript and Python send
   * it. An option is set when its `string` is not empty or its `*string` is not nil. An OAuth2
   * client-credentials scheme names no placement:
   * its middleware sends the token only when the scheme is selected. No pinned Go SDK selects per
   * endpoint (UNCONFIRMED, F11 contract 5).
   *
   * @param scheme - a written security scheme.
   * @param context - the SDK.
   * @returns the row, tab-indented, or `null` when no option supplies the scheme.
   */
  buildSecuritySchemeRow(scheme: ISecuritySchemeModel, context: IGoSdkContext): string | null {
    const { client } = context.model;
    const suppliers = client.options.filter(
      ({ securitySchemeName }) => securitySchemeName === scheme.name,
    );
    if (suppliers.length === 0) {
      return null;
    }
    const options = suppliers.map(
      (option) =>
        `option.${this.goNamingService.toOptionFunctionName(option, context.namingContext)}`,
    );
    const checks = suppliers.map((option) => {
      const unset = this.toConfigFieldType(option, client) === '*string' ? 'nil' : '""';
      return `r.${this.toField(option, context)} != ${unset}`;
    });
    const placement = this.toSecurityPlacement(scheme);
    const sent =
      placement === ''
        ? ''
        : `, sent: func(r *RequestConfig) string { return ${this.toSentValue(scheme, context, tableBasicHeader)} }`;
    return `\t{name: ${toGoStringLiteral(scheme.name)}, options: ${toGoStringLiteral(options.join(' and '))}, isSet: func(r *RequestConfig) bool { return ${checks.join(' && ')} }${placement}${sent}},`;
  }

  /** The `header` or `query` field of a scheme's `securitySchemes` row, or none. */
  private toSecurityPlacement(scheme: ISecuritySchemeModel): string {
    if (scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl !== null) {
      return '';
    }
    if (scheme.kind !== SecuritySchemeKind.apiKey) {
      return ', header: "Authorization"';
    }
    const name = toGoStringLiteral(scheme.apiKeyName ?? '');
    return this.isQueryKey(scheme) ? `, query: ${name}` : `, header: ${name}`;
  }

  /** The scheme an option supplies, or `undefined` when it names none. */
  private findScheme(
    option: IClientOptionModel,
    client: IClientModel,
  ): ISecuritySchemeModel | undefined {
    return client.securitySchemes.find(({ name }) => name === option.securitySchemeName);
  }

  /** The `RequestConfig` field an option stores its value in. */
  private toField(option: IClientOptionModel, context: IGoSdkContext): string {
    return this.goNamingService.toExportedName(option.name, context.namingContext);
  }

  /** Whether a scheme is an API key sent in the query. */
  private isQueryKey(scheme: ISecuritySchemeModel | undefined): boolean {
    return (
      scheme?.kind === SecuritySchemeKind.apiKey &&
      scheme.apiKeyLocation === ParameterLocation.query
    );
  }

  /** Whether an option is the client secret of an OAuth2 client-credentials scheme. */
  private isClientSecret(
    option: IClientOptionModel,
    scheme: ISecuritySchemeModel | undefined,
  ): boolean {
    return (
      scheme?.kind === SecuritySchemeKind.oauth2 &&
      scheme.tokenUrl !== null &&
      option.credentialRole === CredentialRole.clientSecret
    );
  }

  /** A bearer token (H, A): stored, then sent as `authorization`. */
  private buildBearerBody(
    scheme: ISecuritySchemeModel,
    field: string,
    context: IGoSdkContext,
  ): string[] {
    return [
      `\t\tr.${field} = value`,
      `\t\treturn r.Apply(WithHeader("authorization", ${this.toSentValue(scheme, context, bodyBasicHeader)}))`,
    ];
  }

  /** An API key in the query (O) or in a header (L, A). */
  private buildApiKeyBody(
    scheme: ISecuritySchemeModel,
    field: string,
    context: IGoSdkContext,
  ): string[] {
    const name = toGoStringLiteral(scheme.apiKeyName ?? '');
    const sent = this.toSentValue(scheme, context, bodyBasicHeader);
    if (!this.isQueryKey(scheme)) {
      return [`\t\tr.${field} = value`, `\t\treturn r.Apply(WithHeader(${name}, ${sent}))`];
    }
    return [
      '\t\tif value == "" {',
      '\t\t\treturn fmt.Errorf("default param cannot be empty string")',
      '\t\t}',
      `\t\tr.${field} = &value`,
      '\t\tif r.Request == nil {',
      '\t\t\treturn nil',
      '\t\t}',
      `\t\treturn r.Apply(WithQuery(${name}, ${sent}))`,
    ];
  }

  /**
   * Basic credentials: whichever of the username and the password is applied second sends the
   * header. The default scheme word is sent by `SetBasicAuth`; another word replaces `Basic` in what
   * it writes, which keeps one base64 encoder, the standard library's.
   */
  private buildBasicBody(
    scheme: ISecuritySchemeModel,
    option: IClientOptionModel,
    context: IGoSdkContext,
  ): string[] {
    const username = this.toRoleField(CredentialRole.username, scheme, context);
    const password = this.toRoleField(CredentialRole.password, scheme, context);
    const self = this.toField(option, context);
    const other = self === username ? password : username;
    const keyword = scheme.authKeyword ?? defaultBasicKeyword;
    return [
      `\t\tr.${self} = &value`,
      `\t\tif r.${other} == nil {`,
      '\t\t\treturn nil',
      '\t\t}',
      ...this.buildBasicSend(scheme, keyword, context),
    ];
  }

  /** The statements that send basic credentials once both are set. */
  private buildBasicSend(
    scheme: ISecuritySchemeModel,
    keyword: string,
    context: IGoSdkContext,
  ): string[] {
    const username = this.toRoleField(CredentialRole.username, scheme, context);
    const password = this.toRoleField(CredentialRole.password, scheme, context);
    const sent = `\t\treturn r.Apply(WithHeader("authorization", ${this.toSentValue(scheme, context, bodyBasicHeader)}))`;
    if (scheme.isBase64Disabled) {
      return [sent];
    }
    if (keyword === defaultBasicKeyword) {
      return [`\t\tr.Request.SetBasicAuth(*r.${username}, *r.${password})`, '\t\treturn nil'];
    }
    return [
      '\t\tbasic := &http.Request{Header: http.Header{}}',
      `\t\tbasic.SetBasicAuth(*r.${username}, *r.${password})`,
      sent,
    ];
  }

  /**
   * The Go expression of the value a scheme's option sends, read from the `RequestConfig` `r`: the
   * one formula both the option's body and its `securitySchemes` row write, so what `WithSecurity`
   * removes is exactly what the option set. An OAuth2 client-credentials scheme sends its token
   * from its middleware and has none.
   *
   * @param scheme - a written scheme.
   * @param context - the SDK.
   * @param encodeBasic - the expression of `Basic base64(username:password)` from the two fields:
   *   the option body's `basic` request, or the table's `basicAuthorization` call.
   */
  private toSentValue(
    scheme: ISecuritySchemeModel,
    context: IGoSdkContext,
    encodeBasic: (username: string, password: string) => string,
  ): string {
    if (scheme.kind === SecuritySchemeKind.basic) {
      const username = this.toRoleField(CredentialRole.username, scheme, context);
      const password = this.toRoleField(CredentialRole.password, scheme, context);
      const keyword = scheme.authKeyword ?? defaultBasicKeyword;
      if (scheme.isBase64Disabled) {
        return `fmt.Sprintf(${toGoStringLiteral(`${keyword} %s:%s`)}, *r.${username}, *r.${password})`;
      }
      const encoded = encodeBasic(username, password);
      return keyword === defaultBasicKeyword
        ? encoded
        : `strings.Replace(${encoded}, "${defaultBasicKeyword}", ${toGoStringLiteral(keyword)}, 1)`;
    }
    const field = this.toRoleField(CredentialRole.value, scheme, context);
    if (scheme.kind === SecuritySchemeKind.apiKey) {
      return this.isQueryKey(scheme) ? `*r.${field}` : `r.${field}`;
    }
    return `fmt.Sprintf(${toGoStringLiteral(`${scheme.authKeyword ?? defaultBearerKeyword} %s`)}, r.${field})`;
  }

  /**
   * OAuth2 client credentials: the id's option stores it; the secret's option stores the secret and
   * adds the token middleware, reading both fields when a request is sent. The scopes given are the
   * root security list's, sorted and de-duplicated (F11 contract 6): a request without
   * per-endpoint security, or one that selected no alternative, asks for them; under per-endpoint
   * security a request asks for its selected alternative's (`oauth-scopes` slot).
   */
  private buildOAuthBody(
    scheme: ISecuritySchemeModel,
    option: IClientOptionModel,
    context: IGoSdkContext,
  ): string[] {
    const field = this.toField(option, context);
    if (!this.isClientSecret(option, scheme)) {
      return [`\t\tr.${field} = value`, '\t\treturn nil'];
    }
    const id = this.toRoleField(CredentialRole.clientId, scheme, context);
    const scopes = [...new Set(scheme.rootScopes)].sort().map((scope) => toGoStringLiteral(scope));
    const keyword = scheme.authKeyword ?? defaultBearerKeyword;
    return [
      `\t\tr.${field} = value`,
      `\t\treturn r.Apply(WithMiddleware(clientCredentialsMiddleware(tokens, r, &r.${id}, &r.${field}, ${toGoStringLiteral(scheme.tokenUrl ?? '')}, []string{${scopes.join(', ')}}, ${toGoStringLiteral(keyword)})))`,
    ];
  }

  /** The field of the option that supplies one role of a scheme. */
  private toRoleField(
    role: CredentialRole,
    scheme: ISecuritySchemeModel,
    context: IGoSdkContext,
  ): string {
    const supplier = context.model.client.options.find(
      ({ securitySchemeName, credentialRole }) =>
        securitySchemeName === scheme.name && credentialRole === role,
    );
    return this.goNamingService.toExportedName(supplier?.name ?? role, context.namingContext);
  }
}
