import {
  type IClientOptionModel,
  type IResourceModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { goModuleRequirements } from '../constants/go-module-requirements.constant.js';
import { goSurfaceTemplateSlots } from '../constants/go-surface-template-slots.constant.js';
import { goOptionsMemberName, newSdkVersion } from '../constants/go-target.constant.js';
import { requestConfigSlotFields } from '../constants/go-taken-option-names.constant.js';
import { listWrittenResources } from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoSourceRenderer } from './go-source-renderer.service.js';
import type { GoSourceService } from './go-source.service.js';

/** The fields `Clone` copies before the client options' own (H:internal/requestconfig/requestconfig.go:587-594@8dd4897). */
const fixedCloneFields: ReadonlyArray<readonly string[]> = [
  ['MaxRetries:', 'cfg.MaxRetries,'],
  ['RequestTimeout:', 'cfg.RequestTimeout,'],
  ['Context:', 'ctx,'],
  ['Request:', 'req,'],
  ['BaseURL:', 'cfg.BaseURL,'],
  ['HTTPClient:', 'cfg.HTTPClient,'],
  ['Middlewares:', 'cfg.Middlewares,'],
];

/**
 * The names the client section of `client.go` declares (`buildClientSlot`), for the name-clash
 * check (H:client.go:16-73@8dd4897).
 */
const clientDeclaredNames: readonly string[] = ['Client', 'DefaultClientOptions', 'NewClient'];

/**
 * Writes the client's files and the client parts of the runtime templates: `go.mod`,
 * `internal/version.go`, `aliases.go`, and the `client.go`, `requestconfig.go` and
 * `requestoption.go` slots, each in the v2 shape of the reference SDK (H, hypeman-go v0.21.0,
 * `8dd4897`), and on v1 in O's (OneBusAway go-sdk v1.16.0, `f279718`), which differs only in
 * holding the client and its services by pointer.
 *
 * @remarks
 * The client reads `<PREFIX>_BASE_URL`, each option's environment variable and
 * `<PREFIX>_CUSTOM_HEADERS`, in that order, after selecting the first environment
 * (H:client.go:34-52@8dd4897). The first default is `WithHTTPClient(defaultHTTPClient())`
 * (H:client.go:35@8dd4897), from the runtime's `default_http_client.go`, which carries the generated
 * banner (H:default_http_client.go:1@8dd4897): a cloned default transport with a 10-minute
 * response-header timeout. A's older `client.go` lacks it (A:client.go:32@80df704), a vintage
 * difference.
 */
export class GoClientFileService {
  /**
   * @param goNamingService - names the client's types, fields and option functions.
   * @param goSourceService - aligns, wraps and imports as gofmt does.
   * @param goSourceRenderer - lays out the whole files it writes, as gofmt does.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goSourceService: GoSourceService,
    private readonly goSourceRenderer: GoSourceRenderer,
  ) {}

  /**
   * Writes `go.mod`: the module path, the `go` directive, and the runtime's requirements in two
   * blocks, direct then indirect, as H's is laid out (H:go.mod@8dd4897).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  buildGoModFile(context: IGoSdkContext): IOutputFile {
    const blocks = [false, true].map((isIndirect) =>
      goModuleRequirements
        .filter((requirement) => requirement.isIndirect === isIndirect)
        .map(({ path, version }) => `\t${path} ${version}${isIndirect ? ' // indirect' : ''}`)
        .join('\n'),
    );
    const requires = blocks.map((block) => `require (\n${block}\n)\n`).join('\n');
    return {
      path: 'go.mod',
      content: `module ${context.modulePath}\n\ngo ${context.goVersion}\n\n${requires}`,
    };
  }

  /**
   * Writes `internal/version.go`, the version the `User-Agent` and the platform headers send
   * (H:internal/version.go@8dd4897).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  buildVersionFile(context: IGoSdkContext): IOutputFile {
    return {
      path: 'internal/version.go',
      content: `${context.header}${this.goSourceRenderer.renderFile({
        packageName: 'internal',
        imports: [],
        declarations: [`const PackageVersion = "${newSdkVersion}" // x-release-please-version`],
      })}`,
    };
  }

  /**
   * Writes `aliases.go`: `Error`, and on v2 the private embedding aliases before it
   * (H:aliases.go:1-18@8dd4897; O:aliases.go:1-10@f279718, where v1 has no `packages/param`).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  buildAliasesFile(context: IGoSdkContext): IOutputFile {
    const isV2 = context.namingContext.surface === GoSurface.v2;
    const file = this.goSourceRenderer.renderFile({
      packageName: context.packageName,
      imports: [
        `${context.modulePath}/internal/apierror`,
        ...(isV2 ? [`${context.modulePath}/packages/param`] : []),
      ],
      declarations: this.listAliasDeclarations(context.namingContext.surface),
    });
    return { path: 'aliases.go', content: `${context.header}${file}` };
  }

  /**
   * Lists the names `aliases.go` and the client section of `client.go` declare in the root package,
   * for the name-clash check.
   *
   * @param surface - the SDK's surface.
   * @returns the names.
   */
  listRootDeclaredNames(surface: GoSurface): string[] {
    return [
      ...this.goSourceService.listTopLevelNames(this.listAliasDeclarations(surface).join('\n')),
      ...clientDeclaredNames,
    ];
  }

  /** `aliases.go`'s declarations: v2's private aliases of the param embeds, then `Error`. */
  private listAliasDeclarations(surface: GoSurface): string[] {
    return [
      ...(surface === GoSurface.v2
        ? [
            '// aliased to make [param.APIUnion] private when embedding\ntype paramUnion = param.APIUnion',
            '// aliased to make [param.APIObject] private when embedding\ntype paramObj = param.APIObject',
          ]
        : []),
      'type Error = apierror.Error',
    ];
  }

  /**
   * Fills the client slots of the runtime templates.
   *
   * @param context - the SDK.
   * @returns the text of each slot by name: the surface's own lines (`goSurfaceTemplateSlots`),
   *   then `client`, `config-fields`, `clone-fields` and `client-options`.
   */
  buildSlots(context: IGoSdkContext): ReadonlyMap<string, string> {
    const {
      model: { client },
      namingContext,
    } = context;
    const optionFieldNames = client.options.map((option) =>
      this.goNamingService.toExportedName(option.name, namingContext),
    );
    return new Map([
      ...goSurfaceTemplateSlots[namingContext.surface],
      ['client', this.buildClientSlot(context)],
      [
        'config-fields',
        this.joinLines(
          this.goSourceService.alignColumns(
            [
              ...requestConfigSlotFields.map(({ name, type }) => [name, type]),
              ...optionFieldNames.map((name) => [name, 'string']),
            ],
            '\t',
          ),
        ),
      ],
      [
        'clone-fields',
        this.joinLines(
          this.goSourceService.alignColumns(
            [...fixedCloneFields, ...optionFieldNames.map((name) => [`${name}:`, `cfg.${name},`])],
            '\t\t',
          ),
        ),
      ],
      ['client-options', this.buildOptionFunctions(context)],
    ]);
  }

  /**
   * The `Client` struct, `DefaultClientOptions` and `NewClient` (H:client.go:16-73@8dd4897). On v1
   * the services are pointers and `NewClient` returns `*Client` (O:client.go:19-108@f279718,
   * K:client.go:17-64@4b86a0d); the rest is the same text.
   */
  private buildClientSlot(context: IGoSdkContext): string {
    const { namingContext } = context;
    const pointer = this.toPointerPrefix(context);
    const { client } = context.model;
    const prefix = client.environmentVariablePrefix;
    const resources = listWrittenResources(context.model.resources);
    const environmentVariables = [
      ...client.options.flatMap(({ environmentVariable }) =>
        environmentVariable === null ? [] : [environmentVariable],
      ),
      `${prefix}_BASE_URL`,
    ].sort();
    return this.joinLines([
      ...this.goSourceService.wrapComment(
        `Client creates a struct with services and top level methods that help with interacting with the ${context.packageName} API. You should not instantiate this client directly, and instead use the [NewClient] method instead.`,
        '',
      ),
      'type Client struct {',
      ...this.goSourceService.alignColumns(
        [
          [goOptionsMemberName, '[]option.RequestOption'],
          ...resources.map((resource) => this.toClientFieldRow(resource, context)),
        ],
        '\t',
      ),
      '}',
      '',
      ...this.goSourceService.wrapComment(
        `DefaultClientOptions read from the environment (${environmentVariables.join(', ')}). This should be used to initialize new clients.`,
        '',
      ),
      'func DefaultClientOptions() []option.RequestOption {',
      `\tdefaults := []option.RequestOption{${this.buildDefaultOptions(context).join(', ')}}`,
      ...this.buildEnvironmentReads(context),
      '\treturn defaults',
      '}',
      '',
      ...this.goSourceService.wrapComment(
        `NewClient generates a new client with the default option read from the environment (${environmentVariables.join(', ')}). The option passed in as arguments are applied after these default arguments, and all option will be passed down to the services and requests that this client makes.`,
        '',
      ),
      `func NewClient(opts ...option.RequestOption) (r ${pointer}Client) {`,
      '\topts = append(DefaultClientOptions(), opts...)',
      '',
      `\tr = ${pointer === '' ? '' : '&'}Client{${goOptionsMemberName}: opts}`,
      '',
      ...resources.map(
        (resource) =>
          `\tr.${this.toClientFieldName(resource, context)} = ${this.goNamingService.toServiceConstructorName(resource.name, namingContext)}(opts...)`,
      ),
      ...(resources.length === 0 ? [] : ['']),
      '\treturn',
      '}',
    ]);
  }

  /** The options `DefaultClientOptions` starts from: the HTTP client, then the first environment. */
  private buildDefaultOptions(context: IGoSdkContext): string[] {
    const [firstEnvironment] = context.model.client.environments;
    return [
      'option.WithHTTPClient(defaultHTTPClient())',
      ...(firstEnvironment === undefined
        ? []
        : [
            `option.${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, context.namingContext)}()`,
          ]),
    ];
  }

  /** One resource's field of `Client`: its name, then its service, by value on v2 and by pointer on v1. */
  private toClientFieldRow(resource: IResourceModel, context: IGoSdkContext): string[] {
    return [
      this.toClientFieldName(resource, context),
      `${this.toPointerPrefix(context)}${this.goNamingService.toServiceName(resource.name, context.namingContext)}`,
    ];
  }

  /**
   * Names a resource's field of `Client`, the one name `Client`'s struct, `NewClient` and the
   * name-clash check share.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK, whose naming decides the name.
   * @returns the exported field name.
   */
  toClientFieldName(
    resource: IResourceModel,
    context: Pick<IGoSdkContext, 'namingContext'>,
  ): string {
    return this.goNamingService.toExportedName(resource.name, context.namingContext);
  }

  /** `*` on v1, which holds the client and its services by pointer (O:client.go:21,77@f279718); `''` on v2. */
  private toPointerPrefix(context: IGoSdkContext): string {
    return context.namingContext.surface === GoSurface.v1 ? '*' : '';
  }

  /** The environment reads of `DefaultClientOptions`: the base URL, each option, the custom headers. */
  private buildEnvironmentReads(context: IGoSdkContext): string[] {
    const {
      model: { client },
      namingContext,
    } = context;
    const prefix = client.environmentVariablePrefix;
    const reads = [
      { variable: `${prefix}_BASE_URL`, functionName: 'WithBaseURL' },
      ...client.options.flatMap((option) =>
        option.environmentVariable === null
          ? []
          : [
              {
                variable: option.environmentVariable,
                functionName: this.goNamingService.toOptionFunctionName(option, namingContext),
              },
            ],
      ),
    ];
    return [
      ...reads.flatMap(({ variable, functionName }) => [
        `\tif o, ok := os.LookupEnv("${variable}"); ok {`,
        `\t\tdefaults = append(defaults, option.${functionName}(o))`,
        '\t}',
      ]),
      `\tif o, ok := os.LookupEnv("${prefix}_CUSTOM_HEADERS"); ok {`,
      '\t\tfor _, line := range strings.Split(o, "\\n") {',
      '\t\t\tcolon := strings.Index(line, ":")',
      '\t\t\tif colon >= 0 {',
      '\t\t\t\tdefaults = append(defaults, option.WithHeader(strings.TrimSpace(line[:colon]), strings.TrimSpace(line[colon+1:])))',
      '\t\t\t}',
      '\t\t}',
      '\t}',
    ];
  }

  /**
   * The first environment's function and one function per client option
   * (H:option/requestoption.go:262-275@8dd4897; on v1 K:option/requestoption.go:269-274@4b86a0d). A bound bearer option also sets `authorization`;
   * any other option only holds its value (UNCONFIRMED: no observed SDK has such an option).
   */
  private buildOptionFunctions(context: IGoSdkContext): string {
    const {
      model: { client },
      namingContext,
    } = context;
    const [firstEnvironment] = client.environments;
    const environmentLines =
      firstEnvironment === undefined
        ? []
        : [
            '// ' +
              `${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, namingContext)} returns a RequestOption that sets the current`,
            `// environment to be the "${firstEnvironment.name}" environment. An environment specifies which base URL`,
            '// to use by default.',
            `func ${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, namingContext)}() RequestOption {`,
            `\treturn requestconfig.WithDefaultBaseURL("${this.withTrailingSlash(firstEnvironment.baseUrl)}")`,
            '}',
          ];
    const optionBlocks = client.options.map((option) => this.buildOptionFunction(option, context));
    return this.joinLines(
      [environmentLines, ...optionBlocks].flatMap((block, index) =>
        index === 0 ? block : ['', ...block],
      ),
    );
  }

  /** One client option's `With<Option>` function. */
  private buildOptionFunction(option: IClientOptionModel, context: IGoSdkContext): string[] {
    const {
      model: { client },
      namingContext,
    } = context;
    const fieldName = this.goNamingService.toExportedName(option.name, namingContext);
    const functionName = this.goNamingService.toOptionFunctionName(option, namingContext);
    const scheme = client.securitySchemes.find(({ name }) => name === option.securitySchemeName);
    const keyword = scheme?.authKeyword ?? 'Bearer';
    const returnLine =
      scheme?.kind === SecuritySchemeKind.bearer
        ? `\t\treturn r.Apply(WithHeader("authorization", fmt.Sprintf("${keyword} %s", r.${fieldName})))`
        : '\t\treturn nil';
    return [
      `// ${functionName} returns a RequestOption that sets the client setting "${option.name}".`,
      `func ${functionName}(value string) RequestOption {`,
      '\treturn requestconfig.RequestOptionFunc(func(r *requestconfig.RequestConfig) error {',
      `\t\tr.${fieldName} = value`,
      returnLine,
      '\t})',
      '}',
    ];
  }

  /** A base URL with one trailing slash, as `WithDefaultBaseURL` is given it (H:option/requestoption.go:266@8dd4897). */
  private withTrailingSlash(baseUrl: string): string {
    return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  }

  /** Joins lines with LF, no final newline: a slot's text replaces one whole line. */
  private joinLines(lines: readonly string[]): string {
    return lines.join('\n');
  }
}
