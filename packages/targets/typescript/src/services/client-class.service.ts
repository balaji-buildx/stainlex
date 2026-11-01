import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  SecuritySchemeKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { clientMemberNames } from '../constants/client-member-names.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { ResourceMethodService } from './resource-method.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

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
   * @returns the exported class declaration: its options, defaults and machinery, then one
   *   property per written top-level resource, then the client's own written methods.
   * @throws UnwritableSdkModelException for a security scheme other than bearer, or a client method
   *   named like another member of the client.
   */
  buildClientClassDeclaration(model: ISdkModel): ITypeScriptDeclaration {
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
          code: `${this.toOptionName(option, model.casing)}: ${this.renderOptionType(option)}${option.isRequired ? '' : ' | null'};`,
        })),
        { docComment: null, code: 'baseURL: string;\nmaxRetries: number;\ntimeout: number;' },
        this.buildConstructorMember(client, model.casing),
        this.buildAuthHeadersMember(client, model.casing),
        ...clientHttpHelperMethods.map((verb) => this.buildHttpHelperMember(verb)),
        this.buildRequestMember(client),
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
   *
   * @throws UnwritableSdkModelException for a method named, once cased, like an option, a resource
   *   property or another member, which it would replace.
   */
  private buildClientMethodMembers(model: ISdkModel): ITypeScriptMember[] {
    const { client, casing } = model;
    const takenNames = [
      ...clientMemberNames,
      ...client.options.map((option) => this.toOptionName(option, casing)),
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ propertyPath }) => (propertyPath.length === 1 ? propertyPath : [])),
    ];
    return this.resourceLayoutService.listWrittenMethods(client.methods).map((method) => {
      const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
      if (takenNames.includes(methodName)) {
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `method client.${method.name}`,
          `${methodName} is already a member of the client class`,
        );
      }
      return this.resourceMethodService.buildMethodMember('client', method, casing, 'this');
    });
  }

  /**
   * Writes an option's value type, without `| null`.
   *
   * @param option - a client option.
   * @returns the TypeScript type, for example `string`.
   */
  renderOptionType(option: IClientOptionModel): string {
    return this.typeDeclarationService.renderType({
      kind: TypeReferenceKind.primitive,
      primitive: option.type,
      format: null,
      constraints: null,
      isNullable: false,
    });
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
          `@param {${this.renderOptionType(option)} | undefined} [opts.${this.toOptionName(option, casing)}${option.environmentVariable === null ? '' : `=process.env['${option.environmentVariable}'] ?? undefined`}]`,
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
          `this.${this.toOptionName(option, casing)} = ${this.toOptionName(option, casing)};`,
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
    const name = this.toOptionName(option, casing);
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
    const name = this.toOptionName(option, casing);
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
   *
   * @throws UnwritableSdkModelException for more than one scheme: every scheme M0 writes sets
   *   `Authorization`, so a second one would silently replace the first.
   */
  private buildAuthHeadersMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember {
    if (client.securitySchemes.length > 1) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `client ${client.className}`,
        `${client.securitySchemes.length} security schemes would each set the Authorization header`,
      );
    }
    const entries = client.securitySchemes.map((scheme) =>
      this.renderAuthHeader(client, scheme, casing),
    );
    return {
      docComment: null,
      code: `protected authHeaders(): HeadersLike {\nreturn { ${entries.join(', ')} };\n}`,
    };
  }

  /**
   * Writes the header one security scheme sends, from the option that supplies its credential.
   */
  private renderAuthHeader(
    client: IClientModel,
    scheme: ISecuritySchemeModel,
    casing: ICasingModel,
  ): string {
    const option = client.options.find((candidate) => candidate.securitySchemeName === scheme.name);
    if (scheme.kind !== SecuritySchemeKind.bearer || option === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `security scheme ${scheme.name}`,
        `${scheme.kind} credentials; M0 writes bearer tokens only`,
      );
    }
    if (scheme.authKeyword !== null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `security scheme ${scheme.name}`,
        `the x-stainless-auth scheme_keyword ${scheme.authKeyword} is written from F11 (M1b)`,
      );
    }
    const field = `this.${this.toOptionName(option, casing)}`;
    const bearer = `\`Bearer \${${field}}\``;
    return option.isRequired
      ? `Authorization: ${bearer}`
      : `Authorization: ${field} === null ? undefined : ${bearer}`;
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
    const { initialDelayMs, maxDelayMs } = client.retryPolicy;
    return {
      docComment: null,
      code: [
        'request<Rsp>(options: FinalRequestOptions): APIPromise<Rsp> {',
        'return makeRequest<Rsp>(options, {',
        'baseURL: this.baseURL,',
        'headers: this.authHeaders(),',
        'maxRetries: this.maxRetries,',
        `initialRetryDelayMs: ${initialDelayMs},`,
        `maxRetryDelayMs: ${maxDelayMs},`,
        'timeout: this.timeout,',
        '});',
        '}',
      ].join('\n'),
    };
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

  /**
   * Cases an option's name for the options object and the client property.
   */
  private toOptionName(option: IClientOptionModel, casing: ICasingModel): string {
    return this.typeScriptNamingService.toCamelCase(option.name, casing);
  }
}
