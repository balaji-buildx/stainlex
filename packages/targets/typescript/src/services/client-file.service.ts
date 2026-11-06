import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { ClientClassService } from './client-class.service.js';
import type { ResourceFileService } from './resource-file.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Builds `src/client.ts`, the client class and its options, and `src/index.ts`, the package's entry
 * point, in the layout of lithic-node v0.143.0.
 *
 * @remarks
 * The client file declares the `environments` map, the `ClientOptions` interface and the client
 * class. The request machinery lives in the runtime files, so the generated client only resolves its
 * options and hands them to `makeRequest`.
 */
export class ClientFileService {
  /**
   * @param typeScriptNamingService - cases option names.
   * @param clientClassService - builds the client class itself, and writes option types.
   * @param sourceFileRendererService - describes the import statements.
   * @param resourceFileService - imports the types the client's own methods use.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly clientClassService: ClientClassService,
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly resourceFileService: ResourceFileService,
  ) {}

  /**
   * Builds the client file.
   *
   * @param model - the SDK model.
   * @returns the source file at `src/client.ts`. A client with no environment, so no default base
   *   URL, is listed by `ClientClassService.listClientShapes` first.
   */
  buildClientFile(model: ISdkModel): ITypeScriptSourceFile {
    const { client } = model;
    const isBase64Written = client.securitySchemes.some(
      ({ kind, isBase64Disabled }) => kind === SecuritySchemeKind.basic && !isBase64Disabled,
    );
    const isPaginated = model.paginationSchemes.length > 0;
    return {
      path: 'src/client.ts',
      imports: [
        this.sourceFileRendererService.buildNamespaceImport('./core/error', 'Errors'),
        this.sourceFileRendererService.buildNamedImport('./core/api-promise', ['APIPromise']),
        ...(isPaginated
          ? [this.sourceFileRendererService.buildNamespaceImport('./core/pagination', 'Pagination')]
          : []),
        ...(isBase64Written
          ? [
              this.sourceFileRendererService.buildNamedImport('./internal/utils/base64', [
                'toBase64',
              ]),
            ]
          : []),
        this.sourceFileRendererService.buildNamedImport('./internal/utils/env', ['readEnv']),
        this.sourceFileRendererService.buildNamedImport('./internal/headers', ['type HeadersLike']),
        this.sourceFileRendererService.buildNamedImport('./internal/request-options', [
          'makeRequest',
          ...(isPaginated ? ['sendRequest'] : []),
          'type FinalRequestOptions',
          'type RequestOptions',
        ]),
        this.sourceFileRendererService.buildNamespaceImport('./resources/index', 'API'),
        ...this.resourceFileService.buildClientMethodImports(model),
      ],
      declarations: [
        this.buildEnvironmentsDeclaration(client),
        this.buildDeclaration(TypeScriptDeclarationKind.typeAlias, 'Environment', {
          initializer: 'keyof typeof environments',
        }),
        this.buildDeclaration(TypeScriptDeclarationKind.interface, 'ClientOptions', {
          isExported: true,
          members: this.buildClientOptionsMembers(client, model.casing),
        }),
        this.clientClassService.buildClientClassDeclaration(
          model,
          isPaginated ? this.buildListMembers(client) : [],
        ),
      ],
    };
  }

  /**
   * Builds the entry point, which re-exports the client, `APIPromise` and the error classes, and
   * exports the `constants.package` values (F7).
   *
   * @param model - the SDK model.
   * @returns the source file at `src/index.ts`.
   */
  buildIndexFile(model: ISdkModel): ITypeScriptSourceFile {
    const { className } = model.client;
    const reExports = [
      this.sourceFileRendererService.buildNamedImport('./client', [`${className} as default`]),
      this.sourceFileRendererService.buildNamedImport('./core/api-promise', ['APIPromise']),
      ...(model.paginationSchemes.length > 0
        ? [this.sourceFileRendererService.buildNamedImport('./core/pagination', ['PagePromise'])]
        : []),
      this.sourceFileRendererService.buildNamedImport('./client', [
        className,
        'type ClientOptions',
      ]),
      this.sourceFileRendererService.buildNamedImport('./core/error', [
        `${className}Error`,
        ...apiErrorClassNames,
      ]),
    ];
    return {
      path: 'src/index.ts',
      imports: reExports.map((statement) => ({ ...statement, isReExport: true })),
      declarations: model.packageConstants.map(({ name, value }) =>
        this.buildDeclaration(TypeScriptDeclarationKind.constant, name, {
          isExported: true,
          initializer: JSON.stringify(value),
        }),
      ),
    };
  }

  /**
   * Writes the client's page-list helpers, as the reference SDK's client has them (F13):
   * `getAPIList(path, Page, opts)` for a `GET` list, and `requestAPIList(Page, options)`, which
   * sends the request and wraps it in a `PagePromise` that builds the page class from the response.
   */
  private buildListMembers(client: IClientModel): ITypeScriptMember[] {
    const typeParameters =
      'PageClass extends Pagination.AbstractPage<Item> = Pagination.AbstractPage<Item>';
    return [
      {
        docComment: null,
        code: [
          `getAPIList<Item, ${typeParameters}>(path: string, Page: Pagination.PageConstructor<PageClass>, opts?: RequestOptions): Pagination.PagePromise<PageClass, Item> {`,
          "return this.requestAPIList(Page, { method: 'get', path, ...opts });",
          '}',
        ].join('\n'),
      },
      {
        docComment: null,
        code: [
          `requestAPIList<Item = unknown, ${typeParameters}>(Page: Pagination.PageConstructor<PageClass>, options: FinalRequestOptions): Pagination.PagePromise<PageClass, Item> {`,
          `const request = sendRequest(options, ${this.clientClassService.renderRequestDefaults(client)});`,
          'return new Pagination.PagePromise<PageClass, Item>(this, request, Page);',
          '}',
        ].join('\n'),
      },
    ];
  }

  /**
   * Declares the `environments` map, from environment name to base URL, in config order.
   */
  private buildEnvironmentsDeclaration(client: IClientModel): ITypeScriptDeclaration {
    const entries = client.environments.map(
      (environment) =>
        `${this.typeScriptNamingService.toPropertyKey(environment.name)}: ${JSON.stringify(environment.baseUrl)},`,
    );
    return this.buildDeclaration(TypeScriptDeclarationKind.constant, 'environments', {
      initializer: `{\n${entries.join('\n')}\n}`,
    });
  }

  /**
   * Declares the constructor options: one per config option, then the options every client has.
   */
  private buildClientOptionsMembers(
    client: IClientModel,
    casing: ICasingModel,
  ): ITypeScriptMember[] {
    const environmentList = client.environments
      .map((environment) => `- \`${environment.name}\`: \`${environment.baseUrl}\``)
      .join('\n');
    return [
      ...client.options.map((option) => this.buildOptionMember(option, casing)),
      {
        docComment: `Which named environment to send requests to. The first is the default:\n${environmentList}`,
        code: 'environment?: Environment | undefined;',
      },
      {
        docComment: `A base URL to use instead of the environment's. It cannot be combined with \`environment\`.\n\nDefaults to process.env['${client.environmentVariablePrefix}_BASE_URL'].`,
        code: 'baseURL?: string | null | undefined;',
      },
      {
        docComment:
          'The time limit on each attempt of a request, in milliseconds.\n\nA timed-out attempt is retried, so a whole call can take several times this long.\n\n@unit milliseconds',
        code: 'timeout?: number | undefined;',
      },
      {
        docComment: `How many times a request is retried after a transient failure: a lost connection, a\ntimeout, or a 408, 409, 429 or 5xx response.\n\n@default ${client.retryPolicy.maxRetries}`,
        code: 'maxRetries?: number | undefined;',
      },
    ];
  }

  /**
   * Declares one config option. Every option is optional here, because a missing value is reported
   * by the constructor, naming its environment variable.
   */
  private buildOptionMember(option: IClientOptionModel, casing: ICasingModel): ITypeScriptMember {
    const name = this.typeScriptNamingService.toCamelCase(option.name, casing);
    const type = this.clientClassService.renderOptionType(option);
    return {
      docComment:
        option.environmentVariable === null
          ? null
          : `Defaults to process.env['${option.environmentVariable}'].`,
      code: `${name}?: ${type}${option.isRequired ? '' : ' | null'} | undefined;`,
    };
  }

  /**
   * Builds a declaration of a construct, filling the fields it does not use.
   */
  private buildDeclaration(
    kind: TypeScriptDeclarationKind,
    name: string,
    parts: Partial<ITypeScriptDeclaration>,
  ): ITypeScriptDeclaration {
    return {
      kind,
      name,
      isExported: false,
      docComment: null,
      heritage: null,
      members: [],
      initializer: null,
      ...parts,
    };
  }
}
