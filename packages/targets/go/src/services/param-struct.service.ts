import {
  type IEnumTypeReference,
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  ParameterLocation,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { orderGoFields } from '../constants/go-field-order.constant.js';
import { goRootPackageScope, goTarget } from '../constants/go-target.constant.js';
import { listParamsFields, listRequestProperties } from '../constants/go-written-scope.constant.js';
import {
  arrayQueryFormats,
  encodingMethodNames,
  multipartMarshalBodyLines,
  nestedQueryFormats,
  promotedMethodNames,
  toJsonMarshalMethodLines,
} from '../constants/go-params-methods.constant.js';
import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import { GoParamsFieldRun, goParamsFieldRunOrder } from '../enums/go-params-field-run.enum.js';
import type { IGoDeclaredName } from '../interfaces/i-go-declared-name.js';
import type { IGoParamStructParts } from '../interfaces/i-go-param-struct-parts.js';
import type { IGoParamsField } from '../interfaces/i-go-params-field.js';
import type { IGoParamsStruct } from '../interfaces/i-go-params-struct.js';
import type { IGoStructField } from '../interfaces/i-go-struct-field.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import { goBinaryFormat } from './param-type.service.js';

/** The prefix of an optional or nullable primitive's Go type. */
const optPrefix = 'param.Opt[';

/** The prefix of a constant's Go type. */
const constantPrefix = 'constant.';

/**
 * Writes the v2 params structs (tasks 448 and 449): a method's `<Resource><Method>Params`, and a
 * declared object model's params form, `<Model>Param`. Their field types are `ParamTypeService`'s.
 *
 * @remarks
 * - **The struct** is its fields in `orderParamsFields` order, then the embedded `paramObj`
 *   (H:volume.go:151-161@8dd4897), then its encoding's methods, then the inline enums it names, in
 *   field order (H:instancesnapshot.go:90-136@8dd4897).
 * - **The tags.** A JSON or multipart field is `json:"x"`; a query field is `query:"x"`, then
 *   `json:"-"` (H:volume.go:187-191@8dd4897). Every field but a bare primitive and a constant takes
 *   `,omitzero` (H:instancesnapshot.go:70@8dd4897); a required one `api:"required"`
 *   (H:instance.go:1811, 1830@8dd4897); a file `format:"binary"` last (H:build.go:247@8dd4897); a
 *   constant `default:"<value>"` and no `api` tag, documented as elidable
 *   (A:message.go:6613-6614@80df704).
 * - **The methods.** A JSON body has the shadow `MarshalJSON` and `UnmarshalJSON`
 *   (H:volume.go:163-169@8dd4897); the query string `URLQuery()`, returning an error, with the
 *   SDK's `query_settings` (H:volume.go:177-182@8dd4897); a multipart body `MarshalMultipart()`
 *   (H:build.go:279-295@8dd4897).
 * - **A params form** is documented with the model's description, then "The property X is
 *   required." or "The properties A, B are required.", naming the required fields in wire order
 *   (H:ingress.go:148, 206@8dd4897; A:betamessage.go:603-604, 1289, 1681-1682@80df704).
 */
export class ParamStructService {
  /**
   * @param parts - the type, naming, enum and source services.
   */
  constructor(private readonly parts: IGoParamStructParts) {}

  /**
   * Builds a method's params struct.
   *
   * @param resource - the method's resource.
   * @param method - a written method.
   * @param context - the SDK model and its naming.
   * @returns the struct, or `null` when the method has no params fields.
   */
  buildMethodParams(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoTypeContext,
  ): IGoParamsStruct | null {
    const fields = listParamsFields(method);
    if (fields.length === 0) {
      return null;
    }
    const typeName = this.parts.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      context.namingContext,
    );
    return {
      ...this.parts.paramTypeService.toMethodScope(method, typeName),
      typeName,
      docLines: [],
      fields: fields.map(({ wireName, name, type, isRequired, description, location }) => ({
        wireName,
        name,
        type,
        isRequired,
        description,
        location,
      })),
    };
  }

  /**
   * Builds a declared object model's params form.
   *
   * @param definition - a declared object model requests use, whose params form is written.
   * @param context - the SDK model and its naming.
   * @returns the struct.
   */
  buildParamForm(definition: IModelDefinition, context: IGoTypeContext): IGoParamsStruct {
    const fields = listRequestProperties(definition.properties).map(
      ({ wireName, type, isRequired, description }) => ({
        wireName,
        name: wireName,
        type,
        isRequired,
        description,
        location: ParameterLocation.body,
      }),
    );
    const requiredNames = orderGoFields(fields)
      .filter(({ isRequired }) => isRequired)
      .map(({ name }) => this.parts.responseTypeService.toFieldName(name, context));
    const isOne = requiredNames.length === 1;
    const requiredLine =
      requiredNames.length === 0
        ? null
        : `The ${isOne ? 'property' : 'properties'} ${requiredNames.join(', ')} ${isOne ? 'is' : 'are'} required.`;
    const doc = [definition.description, requiredLine].filter((part) => part !== null);
    return {
      ...this.parts.paramTypeService.toParamFormScope(definition),
      typeName: this.parts.goTypeService.toParamFormName(definition.name),
      docLines:
        doc.length === 0 ? [] : this.parts.goSourceService.wrapComment(doc.join('\n\n'), ''),
      fields,
    };
  }

  /**
   * Writes a params struct, its encoding's methods and the inline enums it declares.
   *
   * @param struct - a struct the shape finder let through.
   * @param context - the SDK.
   * @returns the declarations.
   */
  renderParamsStruct(struct: IGoParamsStruct, context: IGoTypeContext): string {
    const fields = this.orderParamsFields(struct, context);
    const methods = this.renderMethods(struct.typeName, struct.encoding, context);
    return [
      [
        ...struct.docLines,
        `type ${struct.typeName} struct {`,
        ...this.parts.goSourceService.renderStructFields(
          fields.map((field) => this.toStructField(field, struct, context)),
        ),
        '\tparamObj',
        '}',
        ...(methods.length === 0 ? [] : ['', ...methods]),
      ].join('\n'),
      ...this.listInlineEnumFields(fields, struct, context).map((field) =>
        this.parts.responseStructService.renderEnum(
          this.requireFieldType(field, struct, context),
          field.description,
          this.requireInlineEnum(field),
          context,
        ),
      ),
    ].join('\n\n');
  }

  /**
   * Lists the names a params struct declares, for the name-clash check: its type in the root
   * package; its fields, its encoding's methods and what `paramObj` promotes, on the type; and its
   * inline enums.
   *
   * @param struct - the struct.
   * @param context - the SDK model and its naming.
   * @param source - what declares it, for the description.
   * @returns the names.
   */
  listParamsStructNames(
    struct: IGoParamsStruct,
    context: IGoTypeContext,
    source: string,
  ): IGoDeclaredName[] {
    const { typeName } = struct;
    const members = [
      ...struct.fields.map(({ name }) => this.parts.responseTypeService.toFieldName(name, context)),
      ...encodingMethodNames[struct.encoding],
      ...promotedMethodNames,
    ];
    return [
      { scope: goRootPackageScope, name: typeName, source },
      ...members.map((name) => ({ scope: `type ${typeName}`, name, source })),
      ...this.listInlineEnumFields(struct.fields, struct, context).flatMap((field) => {
        const enumName = this.parts.paramTypeService.toParamsFieldType(field, struct, context);
        return enumName === null || field.type.kind !== TypeReferenceKind.enum
          ? []
          : this.parts.responseStructService.listEnumNames(
              enumName,
              field.type,
              context,
              `${source} field ${field.wireName}`,
            );
      }),
    ];
  }

  /**
   * The packages a params struct uses: its encoding's, then `param` for a `param.Opt` field, `io`
   * for a file and `shared/constant` for a constant.
   *
   * @param struct - a struct the shape finder let through.
   * @param context - the SDK.
   * @param modulePath - the SDK's module path.
   * @returns the import paths, unsorted.
   */
  listImports(struct: IGoParamsStruct, context: IGoTypeContext, modulePath: string): string[] {
    const goTypes = struct.fields.map((field) => this.requireFieldType(field, struct, context));
    const encodingImports: Record<GoParamsEncoding, string[]> = {
      [GoParamsEncoding.json]: [`${modulePath}/internal/apijson`, `${modulePath}/packages/param`],
      [GoParamsEncoding.query]: ['net/url', `${modulePath}/internal/apiquery`],
      [GoParamsEncoding.multipart]: ['bytes', 'mime/multipart', `${modulePath}/internal/apiform`],
      [GoParamsEncoding.headers]: [],
    };
    return [
      ...encodingImports[struct.encoding],
      ...(goTypes.some((goType) => goType.startsWith(optPrefix))
        ? [`${modulePath}/packages/param`]
        : []),
      ...(goTypes.some((goType) => goType.startsWith('io.')) ? ['io'] : []),
      ...(goTypes.some((goType) => goType.startsWith(constantPrefix))
        ? [`${modulePath}/shared/constant`]
        : []),
    ];
  }

  /**
   * Orders a params struct's fields in six runs, each in `orderGoFields` order: the required
   * `param.Opt` fields, the other required fields, the optional `param.Opt` fields, the other
   * optional fields, the constants, then the header fields.
   *
   * @remarks
   * - Required `param.Opt` first: in all 10 of A's params structs whose required fields mix a
   *   `param.Opt` with other kinds, it leads (`DocumentTitle` before `CitedText`,
   *   A:betamessage.go:606-610@80df704).
   * - Optional `param.Opt` first: in all 11 H params structs that mix it with other optional
   *   fields (`HealthCheckParam`, H:instance.go:449-466@8dd4897; task 448 review, I1).
   * - Constants last: in all 123 of A's params structs with a constant field, the constants follow
   *   every other field, in wire order (`PlainTextSourceParam`, A:message.go:4120-4126@80df704).
   * - Headers last: in all 26 of A's params structs with a header field, it follows every other
   *   field (`BetaFileListParams`, A:betafile.go:205-219@80df704); none has a constant too, and a
   *   header beside a constant is refused.
   * - A required run mixing primitives with models keeps wire order, UNCONFIRMED: H's one such
   *   struct, `SetSnapshotScheduleRequestParam`, is in both wire and kind order
   *   (H:instance.go:1116-1121@8dd4897).
   */
  private orderParamsFields(struct: IGoParamsStruct, context: IGoTypeContext): IGoParamsField[] {
    const runs = new Map(
      struct.fields.map((field) => [
        field,
        this.toFieldRun(field, this.requireFieldType(field, struct, context)),
      ]),
    );
    const ordered = orderGoFields(struct.fields);
    return goParamsFieldRunOrder.flatMap((run) =>
      ordered.filter((field) => runs.get(field) === run),
    );
  }

  /** The run a field is ordered in, by its requiredness and Go type. */
  private toFieldRun(field: IGoParamsField, goType: string): GoParamsFieldRun {
    if (field.location === ParameterLocation.header) {
      return GoParamsFieldRun.header;
    }
    if (goType.startsWith(constantPrefix)) {
      return GoParamsFieldRun.constant;
    }
    const isOpt = goType.startsWith(optPrefix);
    if (field.isRequired) {
      return isOpt ? GoParamsFieldRun.requiredOpt : GoParamsFieldRun.requiredOther;
    }
    return isOpt ? GoParamsFieldRun.optionalOpt : GoParamsFieldRun.optionalOther;
  }

  /** The fields whose inline enums the struct declares after its methods, in field order. */
  private listInlineEnumFields(
    fields: readonly IGoParamsField[],
    struct: IGoParamsStruct,
    context: IGoTypeContext,
  ): IGoParamsField[] {
    return struct.isDeclaringInlineEnums
      ? fields.filter(
          (field) =>
            field.type.kind === TypeReferenceKind.enum &&
            this.parts.paramTypeService.toParamsFieldType(field, struct, context) !== null,
        )
      : [];
  }

  /** A params field: its name, its type, its tags and its doc. */
  private toStructField(
    field: IGoParamsField,
    struct: IGoParamsStruct,
    context: IGoTypeContext,
  ): IGoStructField {
    const goType = this.requireFieldType(field, struct, context);
    const enumValues = this.parts.responseStructService.listEnumValues(
      this.toDocumentedEnumType(field.type),
      context,
    );
    const isConstant = goType.startsWith(constantPrefix);
    const valueLine = isConstant
      ? `This field can be elided, and will marshal its zero value as ${JSON.stringify(this.toConstantValue(field))}.`
      : null;
    const enumLine =
      enumValues.length === 0
        ? null
        : `Any of ${enumValues.map((value) => JSON.stringify(value)).join(', ')}.`;
    const lines = [field.description, valueLine ?? enumLine].filter((line) => line !== null);
    return {
      description: lines.length === 0 ? null : lines.join('\n\n'),
      cells: [
        this.parts.responseTypeService.toFieldName(field.name, context),
        goType,
        this.toTag(field, goType, struct.encoding),
      ],
    };
  }

  /**
   * The type whose values a field's doc lists: a list's inline enum items, whose `[]string` names
   * no enum (`AllowedCallers`, A:message.go:1039-1040@80df704), else the field's own type.
   */
  private toDocumentedEnumType(type: TypeReference): TypeReference {
    return type.kind === TypeReferenceKind.array && type.items.kind === TypeReferenceKind.enum
      ? type.items
      : type;
  }

  /** A field's tags, by its location, encoding and Go type. */
  private toTag(field: IGoParamsField, goType: string, encoding: GoParamsEncoding): string {
    const { wireName } = field;
    if (field.location === ParameterLocation.header) {
      return `\`header:"${wireName},omitzero" json:"-"\``;
    }
    if (goType.startsWith(constantPrefix)) {
      return `\`json:"${wireName}" default:${JSON.stringify(this.toConstantValue(field))}\``;
    }
    const omitzero = this.parts.paramTypeService.isBarePrimitive(goType) ? '' : ',omitzero';
    const api = field.isRequired ? ' api:"required"' : '';
    if (encoding === GoParamsEncoding.query) {
      return `\`query:"${wireName}${omitzero}"${api} json:"-"\``;
    }
    const format = goType === 'io.Reader' ? ` format:"${goBinaryFormat}"` : '';
    return `\`json:"${wireName}${omitzero}"${api}${format}\``;
  }

  /** A constant field's value. */
  private toConstantValue(field: IGoParamsField): string {
    return field.type.kind === TypeReferenceKind.constant ? String(field.type.value) : '';
  }

  /** A params struct's methods, by its encoding. */
  private renderMethods(
    typeName: string,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
  ): string[] {
    if (encoding === GoParamsEncoding.query) {
      const { arrayFormat, nestedFormat } = context.model.querySettings;
      return [
        ...this.parts.goSourceService.wrapComment(
          `URLQuery serializes [${typeName}]'s query parameters as \`url.Values\`.`,
          '',
        ),
        `func (r ${typeName}) URLQuery() (v url.Values, err error) {`,
        '\treturn apiquery.MarshalWithSettings(r, apiquery.QuerySettings{',
        `\t\tArrayFormat:  apiquery.${arrayQueryFormats[arrayFormat]},`,
        `\t\tNestedFormat: apiquery.${nestedQueryFormats[nestedFormat]},`,
        '\t})',
        '}',
      ];
    }
    if (encoding === GoParamsEncoding.headers) {
      return [];
    }
    if (encoding === GoParamsEncoding.multipart) {
      return [
        `func (r ${typeName}) MarshalMultipart() (data []byte, contentType string, err error) {`,
        ...multipartMarshalBodyLines,
        '}',
      ];
    }
    return toJsonMarshalMethodLines(typeName);
  }

  /**
   * A field's Go type.
   *
   * @throws UnwritableSdkModelException when v2 does not write it (a missed shape).
   */
  private requireFieldType(
    field: IGoParamsField,
    struct: IGoParamsStruct,
    context: IGoTypeContext,
  ): string {
    const goType = this.parts.paramTypeService.toParamsFieldType(field, struct, context);
    if (goType === null) {
      throw new UnwritableSdkModelException(goTarget, `field ${field.wireName}`, 'its type');
    }
    return goType;
  }

  /** An inline enum field's enum. */
  private requireInlineEnum(field: IGoParamsField): IEnumTypeReference {
    if (field.type.kind !== TypeReferenceKind.enum) {
      throw new UnwritableSdkModelException(goTarget, `field ${field.wireName}`, 'its enum');
    }
    return field.type;
  }
}
