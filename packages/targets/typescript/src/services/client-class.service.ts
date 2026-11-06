import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  CredentialRole,
  ParameterLocation,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ICredentialReference } from '../interfaces/i-credential-reference.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { ResourceMethodService } from './resource-method.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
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
 * Builds the client class of `src/client.ts`: its constructor, authentication, HTTP helpers and
 * resources.
 *
 * @remarks
 * Every default is baked in from the SDK model, never hard-coded here: the first environment, the
 * retry policy and the timeout (F10, F12). Construction never touches the network, and a required
 * option that resolves to nothing fails there, naming its environment variable (F10 contract 2).
 */
export class ClientClassService {
  /**
   * @param typeScriptNamingService - cases option names.
   * @param typeDeclarationService - writes option types.
   * @param resourceLayoutService - lists the resources and client methods the SDK writes.
   * @param resourceMethodService - writes the client's own methods (`$client`, F6).
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly resourceMethodService: ResourceMethodService,
  ) {}

  /**
   * Declares the client class.
   *
   * @param model - the SDK model.
   * @param listMembers - the page-list helpers, `getAPIList` and `requestAPIList`, written after
   *   `request()`; none when the SDK has no pagination scheme (F13).
   * @returns the exported class declaration: its options, defaults and machinery, then one
   *   property per written top-level resource, then the client's own written methods.
   * @throws UnwritableSdkModelException for a security scheme with no option to read its
   *   credential from, which `ClientShapeService.listClientShapes` lists first.
   */
  buildClientClassDeclaration(
    model: ISdkModel,
    listMembers: readonly ITypeScriptMember[],
  ): ITypeScriptDeclaration {
    const { client } = model;
    return {
      kind: TypeScriptDeclarationKind.class,
      name: client.className,
      isExported: true,
      docComment: this.buildClassDocComment(client),
      heritage: null,
      members: [
        ...client.options.map((option) => ({
          docComment: null,
          code: `${this.typeScriptNamingService.toOptionName(option, model.casing)}: ${this.renderOptionType(option)}${option.isRequired ? '' : ' | null'};`,
        })),
        { docComment: null, code: 'baseURL: string;\nmaxRetries: number;\ntimeout: number;' },
        this.buildConstructorMember(client, model.casing),
        this.buildAuthHeadersMember(client, model.casing),
        ...clientHttpHelperMethods.map((verb) => this.buildHttpHelperMember(verb)),
        this.buildRequestMember(client),
        ...listMembers,
        this.buildStaticsMember(client),
        ...this.resourceLayoutService
          .listWrittenResources(model)
          .filter(({ names }) => names.length === 1)
          .map(({ className, propertyPath }) => ({
            docComment: null,
            code: `${propertyPath.join('.')}: API.${className} = new API.${className}(this);`,
          })),
        ...this.buildClientMethodMembers(model),
      ],
      initializer: null,
    };
  }

  /**
   * Writes the client's own methods, `client.health()`, which call its HTTP helpers directly.
   */
  private buildClientMethodMembers(model: ISdkModel): ITypeScriptMember[] {
    return this.resourceLayoutService
      .listWrittenMethods(model.client.methods)
      .map((method) =>
        this.resourceMethodService.buildMethodMember('client', method, model, 'this'),
      );
  }

  /**
   * Writes an option's value type, without `| null`.
   *
   * @param option - a client option.
   * @returns the TypeScript type, for example `string`.
   */
  renderOptionType(option: IClientOptionModel): string {
    return this.typeDeclarationService.renderPrimitive(option.type);
  }

  /**
   * The constructor: resolves each option from its argument, then its environment variable, and the
   * base URL from `baseURL`, then `<PREFIX>_BASE_URL`, then the environment, then the first one.
   */
  private buildConstructorMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember {
    const prefix = client.environmentVariablePrefix;
    const defaultEnvironment = client.environments[0]?.name ?? '';
    const parameterDocs = [
      ...client.options.map(
        (option) =>
          `@param {${this.renderOptionType(option)} | undefined} [opts.${this.typeScriptNamingService.toOptionName(option, casing)}${option.environmentVariable === null ? '' : `=process.env['${option.environmentVariable}'] ?? undefined`}]`,
      ),
      `@param {Environment} [opts.environment=${defaultEnvironment}] - The named environment to send requests to.`,
      `@param {string} [opts.baseURL=process.env['${prefix}_BASE_URL'] ?? ${client.environments[0]?.baseUrl ?? ''}] - A base URL to use instead of the environment's.`,
      `@param {number} [opts.timeout=${client.timeoutMs}] - The time limit on each attempt, in milliseconds.`,
      `@param {number} [opts.maxRetries=${client.retryPolicy.maxRetries}] - How many times a transient failure is retried.`,
    ];
    const ambiguousURL = JSON.stringify(
      `Ambiguous URL; The \`baseURL\` option (or ${prefix}_BASE_URL env var) and the \`environment\` option are given. If you want to use the environment you must pass baseURL: null`,
    );
    const code = [
      'constructor({',
      `baseURL = readEnv('${prefix}_BASE_URL'),`,
      ...client.options.map((option) => `${this.renderOptionBinding(option, casing)},`),
      '...opts',
      '}: ClientOptions = {}) {',
      ...client.options.flatMap((option) => this.renderRequiredCheck(client, option, casing)),
      'if (baseURL && opts.environment) {',
      `throw new Errors.${client.className}Error(${ambiguousURL});`,
      '}',
      `this.baseURL = baseURL || environments[opts.environment || ${JSON.stringify(defaultEnvironment)}];`,
      `this.timeout = opts.timeout ?? ${client.className}.DEFAULT_TIMEOUT;`,
      `this.maxRetries = opts.maxRetries ?? ${client.retryPolicy.maxRetries};`,
      ...client.options.map(
        (option) =>
          `this.${this.typeScriptNamingService.toOptionName(option, casing)} = ${this.typeScriptNamingService.toOptionName(option, casing)};`,
      ),
      '}',
    ];
    return {
      docComment: `${this.buildClassDocComment(client)}\n\n${parameterDocs.join('\n')}`,
      code: code.join('\n'),
    };
  }

  /**
   * Writes an option's destructuring binding, with its environment variable as the default.
   */
  private renderOptionBinding(option: IClientOptionModel, casing: ICasingModel): string {
    const name = this.typeScriptNamingService.toOptionName(option, casing);
    if (option.environmentVariable === null) {
      return option.isRequired ? name : `${name} = null`;
    }
    const readEnv = `readEnv('${option.environmentVariable}')`;
    return option.isRequired ? `${name} = ${readEnv}` : `${name} = ${readEnv} ?? null`;
  }

  /**
   * Writes the construction-time check of a required option, naming its environment variable.
   */
  private renderRequiredCheck(
    client: IClientModel,
    option: IClientOptionModel,
    casing: ICasingModel,
  ): string[] {
    if (!option.isRequired) {
      return [];
    }
    const name = this.typeScriptNamingService.toOptionName(option, casing);
    const example = `new ${client.className}({ ${name}: 'My ${client.className} ${this.typeScriptNamingService.toTitleWords(option.name, casing)}' })`;
    const message =
      option.environmentVariable === null
        ? `The ${name} option is missing; instantiate the ${client.className} client with it, like ${example}.`
        : `The ${option.environmentVariable} environment variable is missing or empty; either provide it, or instantiate the ${client.className} client with an ${name} option, like ${example}.`;
    return [
      `if (${name} === undefined) {`,
      `throw new Errors.${client.className}Error(${JSON.stringify(message)});`,
      '}',
    ];
  }

  /**
   * Writes `authHeaders()`: the credentials each security scheme sends (F11).
   */
  private buildAuthHeadersMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember {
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

  /**
   * Writes one HTTP helper, such as `get<Rsp>(path, opts)`, which resource methods call.
   */
  private buildHttpHelperMember(verb: string): ITypeScriptMember {
    return {
      docComment: null,
      code: `${verb}<Rsp>(path: string, opts?: RequestOptions): APIPromise<Rsp> {\nreturn this.request<Rsp>({ method: '${verb}', path, ...opts });\n}`,
    };
  }

  /**
   * Writes `request()`, which hands a request and the client's defaults to the runtime.
   */
  private buildRequestMember(client: IClientModel): ITypeScriptMember {
    return {
      docComment: null,
      code: [
        'request<Rsp>(options: FinalRequestOptions): APIPromise<Rsp> {',
        `return makeRequest<Rsp>(options, ${this.renderRequestDefaults(client)});`,
        '}',
      ].join('\n'),
    };
  }

  /**
   * Writes what the client adds to every request it sends: its base URL, authentication, retry
   * policy and timeout.
   *
   * @param client - the client model, whose retry delays are baked in.
   * @returns the object literal `request()` and `requestAPIList()` hand to the runtime.
   */
  renderRequestDefaults(client: IClientModel): string {
    const { initialDelayMs, maxDelayMs } = client.retryPolicy;
    return [
      '{',
      'baseURL: this.baseURL,',
      'headers: this.authHeaders(),',
      'maxRetries: this.maxRetries,',
      `initialRetryDelayMs: ${initialDelayMs},`,
      `maxRetryDelayMs: ${maxDelayMs},`,
      'timeout: this.timeout,',
      '}',
    ].join('\n');
  }

  /**
   * Writes the static members: the class itself, the default timeout and every error class.
   */
  private buildStaticsMember(client: IClientModel): ITypeScriptMember {
    const errorClassNames = [`${client.className}Error`, ...apiErrorClassNames];
    return {
      docComment: null,
      code: [
        `static ${client.className} = this;`,
        `static DEFAULT_TIMEOUT = ${client.timeoutMs};`,
        '',
        ...errorClassNames.map(
          (errorClassName) => `static ${errorClassName} = Errors.${errorClassName};`,
        ),
      ].join('\n'),
    };
  }

  /**
   * The class's own description, shared by the class and its constructor.
   */
  private buildClassDocComment(client: IClientModel): string {
    return `The ${client.className} API client. Each resource of the API is a property of the client.`;
  }
}
