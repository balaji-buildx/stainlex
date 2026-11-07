import {
  BrowserState,
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { isClientCredentialsScheme } from '../constants/client-credentials-scheme.constant.js';
import { clientBaseClassPrefix } from '../constants/runtime-placeholders.constant.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { IClientNamespaceSource } from '../interfaces/i-client-namespace-source.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import type { ClientClassService } from './client-class.service.js';
import type { ResourceFileService } from './resource-file.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * The constructor option a `dangerous_allow` client takes to be built in a browser-like environment
 * (F21, M2c task 117).
 */
const browserOptInMember: ITypeScriptMember = {
  docComment:
    'Lets the client be constructed in a browser-like environment, where every user of the page\ncan read the credentials it sends. Set it only when you accept that risk.\n\n@default false',
  code: 'dangerouslyAllowBrowser?: boolean | undefined;',
};

/** The generated client file. */
const clientFilePath = 'src/client.ts';

/**
 * A module of the SDK runtime. The client base template imports every runtime binding the client
 * and its own methods use, except the upload and stream ones (`methodModuleSpecifiers`), so the
 * client's imports never name one a second time.
 */
const runtimeModuleSpecifierPattern = /^\.\/(core|internal)\//;

/**
 * The runtime modules a `$client` method may import from that the client base template does not
 * already import those bindings from: `Uploadable` and `multipartFormRequestOptions` (F15), and
 * `Stream` and `JSONLDecoder` (F14). Their imports are kept beside the template's; a second import
 * of `./internal/uploads` names other bindings than the template's, so none is declared twice.
 */
const methodModuleSpecifiers: readonly string[] = [
  './core/uploads',
  './internal/uploads',
  './core/streaming',
  './internal/decoders/jsonl',
];

/**
 * Builds `src/client.ts`, the filled client base followed by the client class, and `src/index.ts`,
 * the package's entry point, in the reference SDK's layout; and fills the client base template's
 * slots for the client's imports, its `environments` map and its options (D71).
 *
 * @remarks
 * The request machinery lives in the client base template, `runtime/src/client-base.ts`, so the
 * client file only supplies what differs per SDK.
 */
export class ClientFileService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases option names.
   * @param clientClassService - builds the client class itself, and writes option types.
   * @param sourceFileRendererService - describes and renders the import statements and declarations.
   * @param resourceFileService - imports the types the client's own methods use.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly clientClassService: ClientClassService,
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly resourceFileService: ResourceFileService,
  ) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client } = model;
    return [
      { slot: ClientBaseSlot.clientImports, code: this.renderClientImports(model) },
      {
        slot: ClientBaseSlot.environments,
        code:
          client.environments.length === 0
            ? ''
            : this.renderDeclarations([
                this.buildEnvironmentsDeclaration(client),
                this.buildDeclaration(TypeScriptDeclarationKind.typeAlias, 'Environment', {
                  initializer: 'keyof typeof environments',
                }),
              ]),
      },
      {
        slot: ClientBaseSlot.maxRetriesDoc,
        code: this.sourceFileRendererService
          .renderDocComment(
            `How many times a request is retried after a transient failure: a lost connection, a\ntimeout, or a 408, 409, 429 or 5xx response.\n\n@default ${client.retryPolicy.maxRetries}`,
          )
          .trimEnd(),
      },
      {
        slot: ClientBaseSlot.clientOptions,
        code: this.buildClientOptionsMembers(client, model.casing)
          .map(
            ({ docComment, code }) =>
              `${this.sourceFileRendererService.renderDocComment(docComment)}${code}`,
          )
          .join('\n\n'),
      },
    ];
  }

  /**
   * Builds the client file.
   *
   * @param model - the SDK model.
   * @param clientBase - the filled client base, from `ClientBaseTemplateService.buildClientBase`.
   * @param namespaceSource - the written resource index and pages files the namespace names.
   * @returns `src/client.ts`, unformatted: the client base, then the client class that extends it,
   *   then one `<Client>.<Resource> = API.<Resource>;` per top-level resource and the namespace
   *   merged with the class (`buildNamespaceDeclaration`), as AN `client.ts:1079-1321` places them.
   */
  buildClientFile(
    model: ISdkModel,
    clientBase: string,
    namespaceSource: IClientNamespaceSource,
  ): IOutputFile {
    const { className } = model.client;
    const assignments = namespaceSource.resourceIndexFile.imports
      .flatMap(({ namedBindings }) => namedBindings.filter((name) => !name.startsWith('type ')))
      .map((name) => `${className}.${name} = API.${name};`);
    const clientClass = this.renderDeclarations([
      this.clientClassService.buildClientClassDeclaration(model),
    ]);
    const namespace = this.renderDeclarations([
      this.buildNamespaceDeclaration(className, namespaceSource),
    ]);
    return {
      path: clientFilePath,
      content: `${clientBase}\n${clientClass}\n\n${assignments.join('\n')}\n\n${namespace}\n`,
    };
  }

  /**
   * Builds the entry point, which re-exports the client and its base class, `APIPromise`, the error
   * classes, and `toFile` with the `Uploadable` type (F15, AN `src/index.ts`; the conformance driver
   * reads `toFile` from the module a CommonJS `import()` gives), and exports the `constants.package`
   * values (F7).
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
        `${clientBaseClassPrefix}${className}`,
        'type ClientOptions',
        'type Logger',
        'type LogLevel',
      ]),
      this.sourceFileRendererService.buildNamedImport('./core/error', [
        `${className}Error`,
        ...apiErrorClassNames,
      ]),
      this.sourceFileRendererService.buildNamedImport('./core/uploads', [
        'type Uploadable',
        'toFile',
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
   * Writes the client's own imports, after the template's: the resources, the request options and,
   * with a pagination scheme, the page classes, as the namespaces the client's namespace aliases
   * through (`buildNamespaceDeclaration`), `toBase64` when a basic
   * scheme encodes its credentials, the platform detection (`buildDetectPlatformImports`),
   * `ClientCredentialsTokenManager` when an OAuth2 scheme has a
   * token URL (protocol task 45), and the types the client's own methods use.
   */
  private renderClientImports(model: ISdkModel): string {
    const isBase64Written = model.client.securitySchemes.some(
      ({ kind, isBase64Disabled }) => kind === SecuritySchemeKind.basic && !isBase64Disabled,
    );
    const isTokenManagerUsed = model.client.securitySchemes.some(isClientCredentialsScheme);
    const imports: ITypeScriptImport[] = [
      this.sourceFileRendererService.buildNamespaceImport('./resources/index', 'API'),
      this.sourceFileRendererService.buildNamespaceImport('./internal/request-options', 'Opts'),
      ...(model.paginationSchemes.length > 0
        ? [this.sourceFileRendererService.buildNamespaceImport('./pagination', 'Pagination')]
        : []),
      ...(isBase64Written
        ? [this.sourceFileRendererService.buildNamedImport('./internal/utils/base64', ['toBase64'])]
        : []),
      ...this.buildDetectPlatformImports(model.client),
      ...(isTokenManagerUsed
        ? [
            this.sourceFileRendererService.buildNamedImport('./internal/oauth', [
              'ClientCredentialsTokenManager',
            ]),
          ]
        : []),
      ...this.resourceFileService
        .buildClientMethodImports(model)
        .filter(
          ({ moduleSpecifier }) =>
            !runtimeModuleSpecifierPattern.test(moduleSpecifier) ||
            methodModuleSpecifiers.includes(moduleSpecifier),
        ),
    ];
    return this.sourceFileRendererService
      .render({ path: clientFilePath, imports, declarations: [] })
      .content.trimEnd();
  }

  /**
   * Imports from `./internal/detect-platform`, in one statement: `getPlatformHeaders` unless
   * `omit_stainless_headers` drops the platform headers (F18 contract 10), and `isRunningInBrowser`
   * when the browser guard or the browser headers read it (F21, M2c task 117). Nothing when neither
   * is used, so no import goes unread.
   */
  private buildDetectPlatformImports(client: IClientModel): ITypeScriptImport[] {
    const names = [
      ...(client.isStainlessHeadersOmitted ? [] : ['getPlatformHeaders']),
      ...(client.browser.state === BrowserState.allow && client.browser.headers.length === 0
        ? []
        : ['isRunningInBrowser']),
    ];
    return names.length === 0
      ? []
      : [this.sourceFileRendererService.buildNamedImport('./internal/detect-platform', names)];
  }

  /**
   * Declares the namespace merged with the client class (AN-M2c 11; AN `client.ts:1084-1321`):
   * `RequestOptions`, each page class with the params and response types `src/pagination.ts` declares for it, then
   * every binding `src/resources/index.ts` re-exports, one member per statement and in its order, so
   * `Acme.Account` is `Account`.
   *
   * @remarks
   * Each name is an alias through `API` or `Pagination`, the form AN uses for its shared types
   * (`:1309-1320`) and page classes (`:1089`), rather than AN's `export { … }` of names `client.ts`
   * imports one by one: so no resource or model name can clash with a binding of the client file.
   */
  private buildNamespaceDeclaration(
    className: string,
    { resourceIndexFile, pagesFile }: IClientNamespaceSource,
  ): ITypeScriptDeclaration {
    const toMember = (lines: readonly string[]): ITypeScriptMember => ({
      docComment: null,
      code: lines.join('\n'),
    });
    const resourceMembers = resourceIndexFile.imports.map(({ namedBindings }) =>
      toMember(
        namedBindings.map((binding) =>
          binding.startsWith('type ')
            ? `export ${binding} = API.${binding.slice('type '.length)};`
            : `export import ${binding} = API.${binding};`,
        ),
      ),
    );
    return this.buildDeclaration(TypeScriptDeclarationKind.namespace, className, {
      isExported: true,
      members: [
        toMember(['export type RequestOptions = Opts.RequestOptions;']),
        ...this.listPageNames(pagesFile).map((names) =>
          toMember(names.map((name) => `export import ${name} = Pagination.${name};`)),
        ),
        ...resourceMembers,
      ],
    });
  }

  /**
   * Lists, for each page class `src/pagination.ts` declares, the class and then its `…Params` and
   * `…Response` types, in AN's order (`client.ts:1089-1090`), naming only those the file exports.
   */
  private listPageNames(pagesFile: ITypeScriptSourceFile | null): string[][] {
    const exported = (pagesFile?.declarations ?? []).filter(({ isExported }) => isExported);
    const toBareName = (name: string): string => name.replace(/<.*$/s, '');
    const exportedNames = new Set(exported.map(({ name }) => toBareName(name)));
    return exported
      .filter(({ kind }) => kind === TypeScriptDeclarationKind.class)
      .map(({ name }) =>
        [toBareName(name), `${toBareName(name)}Params`, `${toBareName(name)}Response`].filter(
          (pageName) => exportedNames.has(pageName),
        ),
      );
  }

  /** Renders declarations as whole lines, with no trailing newline, as a block fill is written. */
  private renderDeclarations(declarations: readonly ITypeScriptDeclaration[]): string {
    return this.sourceFileRendererService
      .render({ path: clientFilePath, imports: [], declarations })
      .content.trimEnd();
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
   * Declares the constructor options that differ per SDK: one per config option, then the
   * environment and the base URL, then `dangerouslyAllowBrowser` under `dangerous_allow` (F21, M2c
   * task 117; the reference SDK declares it after `defaultQuery`, so its place here is UNCONFIRMED).
   * The template declares the options every client has after them.
   * With no environments there is no `environment` option, and the base URL is required at
   * construction (ruling M2-Q13).
   */
  private buildClientOptionsMembers(
    client: IClientModel,
    casing: ICasingModel,
  ): ITypeScriptMember[] {
    const baseUrlDefault = `Defaults to process.env['${client.environmentVariablePrefix}_BASE_URL'].`;
    const environmentList = client.environments
      .map((environment) => `- \`${environment.name}\`: \`${environment.baseUrl}\``)
      .join('\n');
    const urlMembers: ITypeScriptMember[] =
      client.environments.length === 0
        ? [
            {
              docComment: `The base URL requests are sent to. It is required, because the API has no named environments.\n\n${baseUrlDefault}`,
              code: 'baseURL?: string | null | undefined;',
            },
          ]
        : [
            {
              docComment: `Which named environment to send requests to. The first is the default:\n${environmentList}`,
              code: 'environment?: Environment | undefined;',
            },
            {
              docComment: `A base URL to use instead of the environment's. It cannot be combined with \`environment\`.\n\n${baseUrlDefault}`,
              code: 'baseURL?: string | null | undefined;',
            },
          ];
    return [
      ...client.options.map((option) => this.buildOptionMember(option, casing)),
      ...urlMembers,
      ...(client.browser.state === BrowserState.dangerousAllow ? [browserOptInMember] : []),
    ];
  }

  /**
   * Declares one config option, documented by its `description` and then the environment variable
   * it defaults to, as the reference SDK documents `baseURL` (AN-M2a row 10). Every option is
   * optional here, because a missing value is reported by the constructor, naming its environment
   * variable.
   */
  private buildOptionMember(option: IClientOptionModel, casing: ICasingModel): ITypeScriptMember {
    const name = this.typeScriptNamingService.toCamelCase(option.name, casing);
    const type = this.clientClassService.renderOptionFieldType(option);
    const docParagraphs = [
      ...(option.description === null ? [] : [option.description]),
      ...(option.environmentVariable === null
        ? []
        : [`Defaults to process.env['${option.environmentVariable}'].`]),
    ];
    return {
      docComment: docParagraphs.length === 0 ? null : docParagraphs.join('\n\n'),
      code: `${name}?: ${type} | undefined;`,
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
