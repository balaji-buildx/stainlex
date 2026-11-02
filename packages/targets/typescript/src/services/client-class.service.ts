import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  type ISecuritySchemeModel,
  SecuritySchemeKind,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { clientHttpHelperMethods } from '../constants/client-http-helpers.constant.js';
import { clientMemberNames } from '../constants/client-member-names.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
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
   * @throws UnwritableSdkModelException for a security scheme with no option to read its
   *   credential from, which `listClientShapes` lists first.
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
   */
  private buildClientMethodMembers(model: ISdkModel): ITypeScriptMember[] {
    return this.resourceLayoutService
      .listWrittenMethods(model.client.methods)
      .map((method) =>
        this.resourceMethodService.buildMethodMember('client', method, model.casing, 'this'),
      );
  }

  /**
   * Lists what about the client M0 cannot write: no environment, so no default base URL (F10);
   * more than one security scheme, each of which would set `Authorization`; a scheme that is not a
   * bearer token read from an option, or one with an `x-stainless-auth` `scheme_keyword` (F11); and
   * a client method named, once cased, like an option, a resource property or another member,
   * which it would replace.
   *
   * @param model - the SDK model.
   * @returns the shapes, in that order.
   */
  listClientShapes(model: ISdkModel): IUnwritableShape[] {
    const { client } = model;
    const subject = `client ${client.className}`;
    return [
      ...(client.environments.length === 0
        ? [
            toUnwritableShape(
              UnwritableShapeKind.noEnvironment,
              null,
              `${subject}: no environments`,
            ),
          ]
        : []),
      ...(client.securitySchemes.length > 1
        ? [
            toUnwritableShape(
              UnwritableShapeKind.multipleSecuritySchemes,
              null,
              `${subject}: ${client.securitySchemes.length} security schemes would each set the Authorization header`,
            ),
          ]
        : []),
      ...client.securitySchemes.flatMap((scheme) => this.listSchemeShapes(client, scheme)),
      ...this.listMethodNameShapes(model),
    ];
  }

  /** Lists what about one security scheme M0 cannot send. */
  private listSchemeShapes(client: IClientModel, scheme: ISecuritySchemeModel): IUnwritableShape[] {
    const subject = `security scheme ${scheme.name}`;
    const hasOption = client.options.some(
      (candidate) => candidate.securitySchemeName === scheme.name,
    );
    return [
      ...(scheme.kind === SecuritySchemeKind.bearer && hasOption
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.securityScheme,
              null,
              `${subject}: ${scheme.kind} credentials; M0 writes bearer tokens only`,
            ),
          ]),
      ...(scheme.authKeyword === null
        ? []
        : [
            toUnwritableShape(
              UnwritableShapeKind.authKeyword,
              null,
              `${subject}: the x-stainless-auth scheme_keyword ${scheme.authKeyword}`,
            ),
          ]),
    ];
  }

  /** Lists each client method named, once cased, like another member of the client. */
  private listMethodNameShapes(model: ISdkModel): IUnwritableShape[] {
    const { client, casing } = model;
    const takenNames = [
      ...clientMemberNames,
      ...client.options.map((option) => this.toOptionName(option, casing)),
      ...this.resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ propertyPath }) => (propertyPath.length === 1 ? propertyPath : [])),
    ];
    return this.resourceLayoutService.listWrittenMethods(client.methods).flatMap((method) => {
      const methodName = this.typeScriptNamingService.toCamelCase(method.name, casing);
      return takenNames.includes(methodName)
        ? [
            toUnwritableShape(
              UnwritableShapeKind.clientMemberCollision,
              method.specPointer,
              `method client.${method.name}: ${methodName} is already a member of the client class`,
            ),
          ]
        : [];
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
   */
  private buildAuthHeadersMember(client: IClientModel, casing: ICasingModel): ITypeScriptMember {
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
    if (option === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `security scheme ${scheme.name}`,
        'no option supplies its credential',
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
