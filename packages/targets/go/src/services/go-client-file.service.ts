import {
  type IClientOptionModel,
  type IResourceModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import { goModuleRequirements } from '../constants/go-module-requirements.constant.js';
import { defaultGoLanguageVersion, newSdkVersion } from '../constants/go-target.constant.js';
import { listWrittenResources } from '../constants/go-written-scope.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoSourceService } from './go-source.service.js';

/** The fields `RequestConfig` holds before the client options' own (H:internal/requestconfig/requestconfig.go:217-220@8dd4897). */
const fixedConfigFields: ReadonlyArray<readonly string[]> = [
  ['DefaultBaseURL', '*url.URL'],
  ['CustomHTTPDoer', 'HTTPDoer'],
  ['HTTPClient', '*http.Client'],
  ['Middlewares', '[]middleware'],
];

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
 * Writes the client's files and the client parts of the runtime templates: `go.mod`,
 * `internal/version.go`, `aliases.go`, and the `client.go`, `requestconfig.go` and
 * `requestoption.go` slots, each in the v2 shape of the reference SDK (H, hypeman-go v0.21.0,
 * `8dd4897`).
 *
 * @remarks
 * The client reads `<PREFIX>_BASE_URL`, each option's environment variable and
 * `<PREFIX>_CUSTOM_HEADERS`, in that order, after selecting the first environment
 * (H:client.go:34-52@8dd4897). H's first default, `WithHTTPClient(defaultHTTPClient())`, comes from
 * the bannerless `default_http_client.go`, whose provenance is not shown (F23, still UNCONFIRMED
 * item 4), so the skeleton leaves it out, as A's bannered `client.go` does (A:client.go:32@80df704).
 */
export class GoClientFileService {
  /**
   * @param goNamingService - names the client's types, fields and option functions.
   * @param goSourceService - aligns, wraps and imports as gofmt does.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goSourceService: GoSourceService,
  ) {}

  /**
   * Writes `go.mod`: the module path, the `go` directive, and the runtime's requirements in two
   * blocks, direct then indirect, as H's is laid out (H:go.mod@8dd4897).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  buildGoModFile(context: IGoSdkContext): IOutputFile {
    const goVersion = context.model.goTarget?.goLanguageVersion ?? defaultGoLanguageVersion;
    const blocks = [false, true].map((isIndirect) =>
      goModuleRequirements
        .filter((requirement) => requirement.isIndirect === isIndirect)
        .map(({ path, version }) => `\t${path} ${version}${isIndirect ? ' // indirect' : ''}`)
        .join('\n'),
    );
    const requires = blocks.map((block) => `require (\n${block}\n)\n`).join('\n');
    return {
      path: 'go.mod',
      content: `module ${context.modulePath}\n\ngo ${goVersion}\n\n${requires}`,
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
      content: `${context.header}package internal\n\nconst PackageVersion = "${newSdkVersion}" // x-release-please-version\n`,
    };
  }

  /**
   * Writes `aliases.go`: the private embedding aliases and `Error` (H:aliases.go:1-18@8dd4897).
   *
   * @param context - the SDK.
   * @returns the file.
   */
  buildAliasesFile(context: IGoSdkContext): IOutputFile {
    const imports = this.goSourceService.renderImports([
      `${context.modulePath}/internal/apierror`,
      `${context.modulePath}/packages/param`,
    ]);
    const declarations = [
      '// aliased to make [param.APIUnion] private when embedding',
      'type paramUnion = param.APIUnion',
      '',
      '// aliased to make [param.APIObject] private when embedding',
      'type paramObj = param.APIObject',
      '',
      'type Error = apierror.Error',
    ];
    return {
      path: 'aliases.go',
      content: `${context.header}package ${context.packageName}\n\n${imports}${declarations.join('\n')}\n`,
    };
  }

  /**
   * Fills the client slots of the runtime templates.
   *
   * @param context - the SDK.
   * @returns the text of each slot by name: `client`, `config-fields`, `clone-fields` and
   *   `client-options`.
   */
  buildSlots(context: IGoSdkContext): ReadonlyMap<string, string> {
    const { casing, client } = context.model;
    const optionRows = client.options.map((option) => [
      this.goNamingService.toExportedName(option.name, casing),
    ]);
    return new Map([
      ['client', this.buildClientSlot(context)],
      [
        'config-fields',
        this.joinLines(
          this.goSourceService.alignColumns(
            [...fixedConfigFields, ...optionRows.map(([name = '']) => [name, 'string'])],
            '\t',
          ),
        ),
      ],
      [
        'clone-fields',
        this.joinLines(
          this.goSourceService.alignColumns(
            [...fixedCloneFields, ...optionRows.map(([name = '']) => [`${name}:`, `cfg.${name},`])],
            '\t\t',
          ),
        ),
      ],
      ['client-options', this.buildOptionFunctions(context)],
    ]);
  }

  /** The `Client` struct, `DefaultClientOptions` and `NewClient` (H:client.go:16-73@8dd4897). */
  private buildClientSlot(context: IGoSdkContext): string {
    const { casing, client } = context.model;
    const prefix = client.environmentVariablePrefix;
    const resources = listWrittenResources(context.model.resources);
    const environmentVariables = [
      ...client.options.flatMap(({ environmentVariable }) =>
        environmentVariable === null ? [] : [environmentVariable],
      ),
      `${prefix}_BASE_URL`,
    ].sort();
    const [firstEnvironment] = client.environments;
    const environmentFunction =
      firstEnvironment === undefined
        ? ''
        : `option.${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, casing)}()`;
    return this.joinLines([
      ...this.goSourceService.wrapComment(
        `Client creates a struct with services and top level methods that help with interacting with the ${context.packageName} API. You should not instantiate this client directly, and instead use the [NewClient] method instead.`,
        '',
      ),
      'type Client struct {',
      ...this.goSourceService.alignColumns(
        [
          ['Options', '[]option.RequestOption'],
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
      `\tdefaults := []option.RequestOption{${environmentFunction}}`,
      ...this.buildEnvironmentReads(context),
      '\treturn defaults',
      '}',
      '',
      ...this.goSourceService.wrapComment(
        `NewClient generates a new client with the default option read from the environment (${environmentVariables.join(', ')}). The option passed in as arguments are applied after these default arguments, and all option will be passed down to the services and requests that this client makes.`,
        '',
      ),
      'func NewClient(opts ...option.RequestOption) (r Client) {',
      '\topts = append(DefaultClientOptions(), opts...)',
      '',
      '\tr = Client{Options: opts}',
      '',
      ...resources.map(
        (resource) =>
          `\tr.${this.goNamingService.toExportedName(resource.name, casing)} = New${this.goNamingService.toServiceName(resource.name, casing)}(opts...)`,
      ),
      ...(resources.length === 0 ? [] : ['']),
      '\treturn',
      '}',
    ]);
  }

  /** One resource's field of `Client`: its name, then its service by value (v2). */
  private toClientFieldRow(resource: IResourceModel, context: IGoSdkContext): string[] {
    const { casing } = context.model;
    return [
      this.goNamingService.toExportedName(resource.name, casing),
      this.goNamingService.toServiceName(resource.name, casing),
    ];
  }

  /** The environment reads of `DefaultClientOptions`: the base URL, each option, the custom headers. */
  private buildEnvironmentReads(context: IGoSdkContext): string[] {
    const { casing, client } = context.model;
    const prefix = client.environmentVariablePrefix;
    const reads = [
      { variable: `${prefix}_BASE_URL`, functionName: 'WithBaseURL' },
      ...client.options.flatMap((option) =>
        option.environmentVariable === null
          ? []
          : [
              {
                variable: option.environmentVariable,
                functionName: this.goNamingService.toOptionFunctionName(option, casing),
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
   * (H:option/requestoption.go:262-275@8dd4897). A bound bearer option also sets `authorization`;
   * any other option only holds its value (UNCONFIRMED: no observed SDK has such an option).
   */
  private buildOptionFunctions(context: IGoSdkContext): string {
    const { casing, client } = context.model;
    const [firstEnvironment] = client.environments;
    const environmentLines =
      firstEnvironment === undefined
        ? []
        : [
            '// ' +
              `${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, casing)} returns a RequestOption that sets the current`,
            `// environment to be the "${firstEnvironment.name}" environment. An environment specifies which base URL`,
            '// to use by default.',
            `func ${this.goNamingService.toEnvironmentFunctionName(firstEnvironment, casing)}() RequestOption {`,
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
    const { casing, client } = context.model;
    const fieldName = this.goNamingService.toExportedName(option.name, casing);
    const functionName = this.goNamingService.toOptionFunctionName(option, casing);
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
