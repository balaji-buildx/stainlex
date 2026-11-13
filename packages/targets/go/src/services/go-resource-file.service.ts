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
  listResponseProperties,
  listWrittenMethods,
} from '../constants/go-written-scope.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoStructField } from '../interfaces/i-go-struct-field.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoServiceRenderer } from './go-service-renderer.service.js';
import type { GoSourceService } from './go-source.service.js';
import type { GoTypeService } from './go-type.service.js';

/**
 * Writes one resource's file in the v2 shape: its service, its methods, its models and its params
 * types (H:image.go@8dd4897, H:health.go@8dd4897, H:volume.go:151-169@8dd4897).
 *
 * @remarks
 * Fields are written required first, then optional, each in wire-name order, as H's are
 * (H:image.go:82-128@8dd4897 against the spec's `Image` property order). A model's trailing `JSON`
 * struct holds one `respjson.Field` per property, `ExtraFields` and `raw`. The service and its
 * methods are `GoServiceRenderer`'s, the same text on v1 but for the pointer. Only what
 * `GoShapeFinderService` lets through reaches here.
 */
export class GoResourceFileService {
  /**
   * @param goNamingService - names the file, types and fields.
   * @param goTypeService - writes the field types.
   * @param goSourceService - aligns, wraps and imports as gofmt does.
   * @param goServiceRenderer - writes the service and its methods, shared with v1.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goTypeService: GoTypeService,
    private readonly goSourceService: GoSourceService,
    private readonly goServiceRenderer: GoServiceRenderer,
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
      this.goServiceRenderer.renderService(resource, context),
      ...models.map((definition) => this.buildModel(definition, context)),
      ...paramsMethods.map((method) => this.buildParams(resource, method, context)),
    ];
    const imports = this.goSourceService.renderImports(
      this.listImports(resource, models.length > 0, paramsMethods.length > 0, context),
    );
    return {
      path: this.goNamingService.toResourceFilePath(resource.name, namingContext),
      content: `${context.header}package ${context.packageName}\n\n${imports}${sections.join('\n\n')}\n`,
    };
  }

  /** The packages the file uses: its service section's, then its types'. */
  private listImports(
    resource: IResourceModel,
    hasModels: boolean,
    hasParams: boolean,
    context: IGoSdkContext,
  ): string[] {
    const modulePath = context.modulePath;
    return [
      ...this.goServiceRenderer.listImports(resource, context),
      ...(hasModels || hasParams ? [`${modulePath}/internal/apijson`] : []),
      ...(hasParams ? [`${modulePath}/packages/param`] : []),
      ...(hasModels ? [`${modulePath}/packages/respjson`] : []),
    ];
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
