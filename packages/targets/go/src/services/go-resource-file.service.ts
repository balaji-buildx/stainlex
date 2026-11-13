import {
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IPropertyModel,
  type IResourceModel,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import {
  listBodyFields,
  listPathArguments,
  listResponseProperties,
  listWrittenMethods,
  requireHttpMethodConstant,
} from '../constants/go-written-scope.constant.js';
import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoStructField } from '../interfaces/i-go-struct-field.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoSourceService } from './go-source.service.js';
import type { GoTypeService } from './go-type.service.js';

/** A path template's parameter, `{name}`, which `fmt.Sprintf` fills with `%s`. */
const pathParameterPattern = /\{[^}]+\}/g;

/**
 * Writes one resource's file in the v2 shape: its service, its methods, its models and its params
 * types (H:image.go@8dd4897, H:health.go@8dd4897, H:volume.go:151-169@8dd4897).
 *
 * @remarks
 * Fields are written required first, then optional, each in wire-name order, as H's are
 * (H:image.go:82-128@8dd4897 against the spec's `Image` property order). A model's trailing `JSON`
 * struct holds one `respjson.Field` per property, `ExtraFields` and `raw`. A method sends its path
 * through `fmt.Sprintf` with no escaping, and refuses an empty path argument before the request
 * (H:image.go:71-80@8dd4897). Only what `GoShapeFinderService` lets through reaches here.
 */
export class GoResourceFileService {
  /**
   * @param goNamingService - names the service, methods, types and fields.
   * @param goTypeService - writes the field and result types.
   * @param goSourceService - aligns, wraps and imports as gofmt does.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goTypeService: GoTypeService,
    private readonly goSourceService: GoSourceService,
  ) {}

  /**
   * Writes one resource's file.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK.
   * @returns the file, at `<prefix>.go`.
   */
  buildFile(resource: IResourceModel, context: IGoSdkContext): IOutputFile {
    const { namingContext } = context;
    const methods = listWrittenMethods(resource.methods);
    const models = context.model.models.filter(
      ({ resourcePath }) => resourcePath.length === 1 && resourcePath[0] === resource.name,
    );
    const paramsMethods = methods.filter((method) => listBodyFields(method).length > 0);
    const sections = [
      this.buildService(resource, context),
      ...methods.map((method) => this.buildMethod(resource, method, context)),
      ...models.map((definition) => this.buildModel(definition, context)),
      ...paramsMethods.map((method) => this.buildParams(resource, method, context)),
    ];
    const imports = this.goSourceService.renderImports(
      this.listImports(methods, models.length > 0, paramsMethods.length > 0, context),
    );
    return {
      path: this.goNamingService.toResourceFilePath(resource.name, namingContext),
      content: `${context.header}package ${context.packageName}\n\n${imports}${sections.join('\n\n')}\n`,
    };
  }

  /** The packages the file uses. */
  private listImports(
    methods: readonly IMethodModel[],
    hasModels: boolean,
    hasParams: boolean,
    context: IGoSdkContext,
  ): string[] {
    const hasPathArguments = methods.some((method) => listPathArguments(method).length > 0);
    const modulePath = context.modulePath;
    return [
      ...(methods.length > 0 ? ['context', 'net/http', 'slices'] : []),
      ...(hasPathArguments ? ['errors', 'fmt'] : []),
      ...(hasModels || hasParams ? [`${modulePath}/internal/apijson`] : []),
      `${modulePath}/internal/requestconfig`,
      `${modulePath}/option`,
      ...(hasParams ? [`${modulePath}/packages/param`] : []),
      ...(hasModels ? [`${modulePath}/packages/respjson`] : []),
    ];
  }

  /** The service struct and its constructor (H:health.go:16-33@8dd4897). */
  private buildService(resource: IResourceModel, context: IGoSdkContext): string {
    const { namingContext } = context;
    const serviceName = this.goNamingService.toServiceName(resource.name, namingContext);
    const constructorName = this.goNamingService.toServiceConstructorName(
      resource.name,
      namingContext,
    );
    return [
      ...this.goSourceService.wrapComment(
        `${serviceName} contains methods and other services that help with interacting with the ${context.packageName} API.\n\nNote, unlike clients, this service does not read variables from the environment automatically. You should not instantiate this service directly, and instead use the [${constructorName}] method instead.`,
        '',
      ),
      `type ${serviceName} struct {`,
      '\tOptions []option.RequestOption',
      '}',
      '',
      ...this.goSourceService.wrapComment(
        `${constructorName} generates a new service that applies the given options to each request. These options are applied after the parent client's options (if there is one), and before any request-specific options.`,
        '',
      ),
      `func ${constructorName}(opts ...option.RequestOption) (r ${serviceName}) {`,
      `\tr = ${serviceName}{}`,
      '\tr.Options = opts',
      '\treturn',
      '}',
    ].join('\n');
  }

  /** One method (H:image.go:42-80@8dd4897). */
  private buildMethod(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
  ): string {
    const { namingContext } = context;
    const serviceName = this.goNamingService.toServiceName(resource.name, namingContext);
    const pathArguments = listPathArguments(method);
    const argumentNames = pathArguments.map(({ name }) =>
      this.goNamingService.toLocalName(name, namingContext),
    );
    const hasBody = listBodyFields(method).length > 0;
    const parameters = [
      'ctx context.Context',
      ...argumentNames.map((name) => `${name} string`),
      ...(hasBody
        ? [
            `body ${this.goNamingService.toParamsTypeName(resource.name, method.name, namingContext)}`,
          ]
        : []),
      'opts ...option.RequestOption',
    ];
    const result = this.toMethodResult(method);
    const methodName = this.goNamingService.toMethodName(method.name, namingContext);
    const httpMethod = requireHttpMethodConstant(method);
    return [
      `func (r *${serviceName}) ${methodName}(${parameters.join(', ')}) ${result.signature} {`,
      '\topts = slices.Concat(r.Options, opts)',
      ...result.preludeLines,
      ...pathArguments.flatMap((parameter) => [
        `\tif ${this.goNamingService.toLocalName(parameter.name, namingContext)} == "" {`,
        `\t\terr = errors.New("missing required ${parameter.wireName} parameter")`,
        `\t\t${result.errorReturn}`,
        '\t}',
      ]),
      `\tpath := ${this.toPathExpression(method.path, argumentNames)}`,
      `\terr = requestconfig.ExecuteNewRequest(ctx, ${httpMethod}, path, ${hasBody ? 'body' : 'nil'}, ${result.destination}, opts...)`,
      result.finalReturn,
      '}',
    ].join('\n');
  }

  /** How a method reads for its result: a decoded response, or only an error (H:image.go:58-80@8dd4897). */
  private toMethodResult(method: IMethodModel): IGoMethodResult {
    const resultType = this.goTypeService.toMethodResultType(method) ?? null;
    if (resultType === null) {
      return {
        signature: '(err error)',
        errorReturn: 'return err',
        destination: 'nil',
        finalReturn: '\treturn err',
        preludeLines: [
          '\topts = append([]option.RequestOption{option.WithHeader("Accept", "*/*")}, opts...)',
        ],
      };
    }
    return {
      signature: `(res *${resultType}, err error)`,
      errorReturn: 'return nil, err',
      destination: '&res',
      finalReturn: '\treturn res, err',
      preludeLines: [],
    };
  }

  /**
   * The path, relative to the base URL: a string literal, or `fmt.Sprintf` with one `%s` per path
   * argument in path order, with no escaping (go-output-observed-v1, "Query, multipart and path").
   */
  private toPathExpression(path: string, argumentNames: readonly string[]): string {
    const relativePath = path.replace(/^\//, '');
    if (argumentNames.length === 0) {
      return `"${relativePath}"`;
    }
    const format = relativePath.replaceAll('%', '%%').replace(pathParameterPattern, '%s');
    return `fmt.Sprintf("${format}", ${argumentNames.join(', ')})`;
  }

  /** A declared model and its `RawJSON` and `UnmarshalJSON` (H:health.go:43-58@8dd4897). */
  private buildModel(definition: IModelDefinition, context: IGoSdkContext): string {
    const properties = this.orderFields(listResponseProperties(definition.properties));
    const fields = properties.map((property) => this.toResponseField(property, context));
    const metadataRows = [
      ...properties.map(({ wireName }) => [
        this.goNamingService.toExportedName(wireName, context.namingContext),
        'respjson.Field',
      ]),
      ['ExtraFields', 'map[string]respjson.Field'],
      ['raw', 'string'],
    ];
    return [
      ...this.renderTypeOpen(definition.name, definition.description),
      ...this.renderFields(fields),
      '\t// JSON contains metadata for fields, check presence with [respjson.Field.Valid].',
      '\tJSON struct {',
      ...this.goSourceService.alignColumns(metadataRows, '\t\t'),
      '\t} `json:"-"`',
      '}',
      '',
      '// Returns the unmodified JSON received from the API',
      `func (r ${definition.name}) RawJSON() string { return r.JSON.raw }`,
      `func (r *${definition.name}) UnmarshalJSON(data []byte) error {`,
      '\treturn apijson.UnmarshalRoot(data, r)',
      '}',
    ].join('\n');
  }

  /** A method's params type, its `MarshalJSON` and `UnmarshalJSON` (H:volume.go:151-169@8dd4897). */
  private buildParams(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
  ): string {
    const typeName = this.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      context.namingContext,
    );
    const fields = this.orderFields(listBodyFields(method)).map((parameter) =>
      this.toParamsField(parameter, context),
    );
    return [
      `type ${typeName} struct {`,
      ...this.renderFields(fields),
      '\tparamObj',
      '}',
      '',
      `func (r ${typeName}) MarshalJSON() (data []byte, err error) {`,
      `\ttype shadow ${typeName}`,
      '\treturn param.MarshalObject(r, (*shadow)(&r))',
      '}',
      `func (r *${typeName}) UnmarshalJSON(data []byte) error {`,
      '\treturn apijson.UnmarshalRoot(data, r)',
      '}',
    ].join('\n');
  }

  /** A type's doc comment and opening line. */
  private renderTypeOpen(typeName: string, description: string | null): string[] {
    return [
      ...(description === null ? [] : this.goSourceService.wrapComment(description, '')),
      `type ${typeName} struct {`,
    ];
  }

  /** Struct fields: a field with a comment starts a new run of aligned rows, as gofmt aligns them. */
  private renderFields(fields: readonly IGoStructField[]): string[] {
    const lines: string[] = [];
    let run: Array<readonly string[]> = [];
    const flush = (): void => {
      lines.push(...this.goSourceService.alignColumns(run, '\t'));
      run = [];
    };
    for (const field of fields) {
      if (field.description !== null) {
        flush();
        lines.push(...this.goSourceService.wrapComment(field.description, '\t'));
      }
      run.push(field.cells);
    }
    flush();
    return lines;
  }

  /** A response field: `json:"x"`, then `api:"nullable"` or `api:"required"` (H:image.go:84-110@8dd4897). */
  private toResponseField(property: IPropertyModel, context: IGoSdkContext): IGoStructField {
    const flag = this.toApiFlag(property.type.isNullable, property.isRequired);
    return {
      description: property.description,
      cells: [
        this.goNamingService.toExportedName(property.wireName, context.namingContext),
        this.goTypeService.requireResponseType(property.type, `property ${property.wireName}`),
        `\`json:"${property.wireName}"${flag}\``,
      ],
    };
  }

  /** A params field: required bare with `api:"required"`, optional `param.Opt` with `omitzero`. */
  private toParamsField(parameter: IParameterModel, context: IGoSdkContext): IGoStructField {
    const tag = parameter.isRequired
      ? `\`json:"${parameter.wireName}" api:"required"\``
      : `\`json:"${parameter.wireName},omitzero"\``;
    return {
      description: parameter.description,
      cells: [
        this.goNamingService.toExportedName(parameter.name, context.namingContext),
        this.goTypeService.requireParamsFieldType(
          parameter.type,
          parameter.isRequired,
          `body field ${parameter.wireName}`,
        ),
        tag,
      ],
    };
  }

  /** The `api` tag a response field carries: nullable wins over required (UNCONFIRMED for both). */
  private toApiFlag(isNullable: boolean, isRequired: boolean): string {
    if (isNullable) {
      return ' api:"nullable"';
    }
    return isRequired ? ' api:"required"' : '';
  }

  /** Required fields first, then optional, each in wire-name order. */
  private orderFields<T extends IPropertyModel | IParameterModel>(fields: readonly T[]): T[] {
    const byWireName = (first: T, second: T): number => (first.wireName < second.wireName ? -1 : 1);
    return [
      ...fields.filter(({ isRequired }) => isRequired).sort(byWireName),
      ...fields.filter(({ isRequired }) => !isRequired).sort(byWireName),
    ];
  }
}
