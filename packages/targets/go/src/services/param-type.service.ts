import {
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  ModelWireUse,
  ParameterLocation,
  PrimitiveKind,
  RequestEncoding,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { goTarget } from '../constants/go-target.constant.js';
import {
  isStreamSwitch,
  listEncodedFields,
  listRequestProperties,
  listV2BodyFields,
} from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import { GoParamsEncoding } from '../enums/go-params-encoding.enum.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoParamsField } from '../interfaces/i-go-params-field.js';
import type { IGoParamsScope } from '../interfaces/i-go-params-scope.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoTypeService } from './go-type.service.js';
import type { ParamHeaderService } from './param-header.service.js';
import type { ResponseTypeService } from './response-type.service.js';

/** The format a multipart file field keeps in its `format` tag (H:build.go:247@8dd4897). */
export const goBinaryFormat = 'binary';

/** The Go type of a multipart file field (H:build.go:247@8dd4897). */
const fileType = 'io.Reader';

/** How the v2 params forms of a struct are written, for a params form's own fields. */
const paramFormScope: IGoParamsScope = {
  encoding: GoParamsEncoding.json,
  inlineEnumOwner: null,
  isDeclaringInlineEnums: false,
};

/**
 * The v2 params field type rule (task 449), one rule for the writer and the shape finder, so a
 * params field is written or refused, never dropped.
 *
 * @remarks
 * - **A primitive** without a `format` is the bare type when required and not nullable, else
 *   `param.Opt[T]` (H:volume.go:153-157@8dd4897). Nullable is `param.Opt[T]` too, which
 *   `param.Null[T]()` sets to null: A's `Metadata.user_id` is `anyOf [string, null]`
 *   (anthropic-04225437-openapi.yml:11763-11766) and A writes `UserID param.Opt[string]`
 *   (A:message.go:4021@80df704); a required nullable one stays `param.Opt[T]`
 *   (`DocumentTitle`, required and `anyOf [string, null]`, anthropic-04225437-openapi.yml:12058-12069;
 *   A:betamessage.go:606@80df704).
 * - **A declared object model** is its params form, `<Model>Param`, when that is written; **a
 *   declared enum** is its own type (`Kind SnapshotKind`, H:instancesnapshot.go:70@8dd4897); **an
 *   inline enum** is `<Owner><Field>` (`IGoParamsScope.inlineEnumOwner`).
 * - **A string constant** is `constant.<Name>` (A:message.go:6613-6614@80df704), only when
 *   required; a described one keeps its description (A:message.go:6504-6509@80df704).
 * - **A list** of primitives or of params forms is `[]T` (H:instance.go:1439, 1472@8dd4897); of an
 *   inline string enum `[]string`, documented with its values (`AllowedCallers`,
 *   A:message.go:1039-1040@80df704). A list of a declared closed enum is refused, in a JSON body
 *   and in a header: no pin in A@80df704 or H@8dd4897 shows one (the census found 0 of 116 closed
 *   enums as list elements). A list of a declared open enum, an alias of `string` (task 450-E),
 *   is `[]<OpenEnum>` in a header, A's `Betas []AnthropicBeta` (A:betafile.go:217@80df704), and is
 *   refused in a JSON body: A lists one only as a header.
 * - **A header** is `ParamHeaderService`'s rule (task 450-E): an optional list of a declared open
 *   enum. **A field of an open enum** is its alias, `Model Model \`json:"model,omitzero"
 *   api:"required"\`` (A:message.go:9171@80df704), when it is required and not nullable in a JSON
 *   body; an optional or nullable one, and one in the query string or a multipart body, has no
 *   pin and is refused.
 * - **The query string** takes primitives, enums and maps (`Tags map[string]string
 *   \`query:"tags,omitzero" json:"-"\``, H:build.go:299@8dd4897; H:instance.go:1746-1756, 1811,
 *   1830@8dd4897; A:model.go:298-305@80df704): no H or A query field is a list or a struct.
 * - **A map** is `GoTypeService.toMapType`'s, in a JSON body or the query string (H:device.go:195,
 *   build.go:299@8dd4897).
 * - **A multipart body** takes primitives and a required file, `io.Reader` (H:build.go:247-273@8dd4897).
 *   An optional single file, an enum and a struct in one are unpinned, and a list of files
 *   (A:betaskill.go:298@80df704) is not written yet, so all are refused.
 * - An optional nullable primitive in the query string or a multipart body is `param.Opt[T]`
 *   (A:betaskill.go:293, 333, 340, betaskillversion.go:348@80df704); a required nullable one there is
 *   written the same way, UNCONFIRMED: A has none.
 * - Everything else is refused: a nullable model, enum or list (only a doc comment names
 *   `param.NullStruct`), a list of nullable items, unions (`Of*` request unions), inline
 *   objects, maps, and formats beyond `GoTypeService.toParamsPrimitiveType`'s; a list of enums in
 *   the query string or a multipart body.
 */
export class ParamTypeService {
  /**
   * @param responseTypeService - finds and classifies declared models, and names fields.
   * @param goTypeService - writes primitives, names enum constants and constant types.
   * @param paramHeaderService - types header fields and finds the unpinned ones.
   */
  constructor(
    private readonly responseTypeService: ResponseTypeService,
    private readonly goTypeService: GoTypeService,
    private readonly paramHeaderService: ParamHeaderService,
  ) {}

  /**
   * Writes a params field's Go type.
   *
   * @param field - the field.
   * @param scope - the struct's encoding and inline-enum owner.
   * @param context - the SDK model and its naming.
   * @param seen - the params forms already on the path, so a cycle is refused.
   * @returns the Go type, or `null` when v2 does not write it.
   */
  toParamsFieldType(
    field: IGoParamsField,
    scope: IGoParamsScope,
    context: IGoTypeContext,
    seen: readonly string[] = [],
  ): string | null {
    const { type } = field;
    if (field.location === ParameterLocation.header) {
      return this.paramHeaderService.toHeaderFieldType(field, context);
    }
    if (type.kind === TypeReferenceKind.primitive) {
      return this.toPrimitiveFieldType(field, scope.encoding);
    }
    if (type.isNullable) {
      return null;
    }
    if (type.kind === TypeReferenceKind.constant) {
      return this.toConstantFieldType(field, scope.encoding, context);
    }
    if (type.kind === TypeReferenceKind.enum) {
      return this.toInlineEnumType(field, scope, context);
    }
    return this.toContainerFieldType(field, scope.encoding, context, seen);
  }

  /**
   * Whether a declared object model's params form is written: every property it sends has a type
   * v2 writes in a JSON body.
   *
   * @param definition - a declared object model used in requests.
   * @param context - the SDK model and its naming.
   * @param seen - the models already on the path, so a cycle is refused, never followed forever.
   * @returns whether it is written.
   */
  isWrittenParamForm(
    definition: IModelDefinition,
    context: IGoTypeContext,
    seen: readonly string[] = [],
  ): boolean {
    const scope = this.toParamFormScope(definition);
    return (
      this.responseTypeService.toModelKind(definition, context) === GoModelKind.object &&
      !seen.includes(definition.name) &&
      listRequestProperties(definition.properties).every(
        (property) =>
          this.toParamsFieldType(
            { ...property, name: property.wireName, location: ParameterLocation.body },
            scope,
            context,
            [...seen, definition.name],
          ) !== null,
      )
    );
  }

  /**
   * The scope of a declared model's params form: a JSON body whose inline enums are the response
   * struct's, `<Model><Field>`, when responses use the model too and declare every such enum (no
   * write-only one), and refused otherwise (no pin shows a request-only model's inline enum on v2).
   *
   * @param definition - a declared object model used in requests.
   * @returns the scope.
   */
  toParamFormScope(definition: IModelDefinition): IGoParamsScope {
    const hasWriteOnlyEnum = definition.properties.some(
      ({ type, isWriteOnly }) => isWriteOnly && type.kind === TypeReferenceKind.enum,
    );
    return definition.wireUse === ModelWireUse.both && !hasWriteOnlyEnum
      ? { ...paramFormScope, inlineEnumOwner: definition.name }
      : paramFormScope;
  }

  /**
   * The scope of a method's params struct: a multipart or JSON body when it has body fields, else
   * the query string when it has query fields, else header fields alone; its inline enums are its
   * own, `<Params><Field>` (H:instance.go:1460, 1571@8dd4897).
   *
   * @param method - a written method.
   * @param typeName - its params type's name.
   * @returns the scope.
   */
  toMethodScope(method: IMethodModel, typeName: string): IGoParamsScope {
    const isMultipart = method.requestEncoding === RequestEncoding.multipart;
    const bodyEncoding = isMultipart ? GoParamsEncoding.multipart : GoParamsEncoding.json;
    const encodedEncoding =
      listV2BodyFields(method).length > 0 ? bodyEncoding : GoParamsEncoding.query;
    return {
      encoding: listEncodedFields(method).length > 0 ? encodedEncoding : GoParamsEncoding.headers,
      inlineEnumOwner: typeName,
      isDeclaringInlineEnums: true,
    };
  }

  /**
   * Describes each parameter of a method v2 does not write, for the shape finder. A constant the
   * SDK fills in is a params field like any other: written in a JSON body, refused elsewhere. A
   * dual-mode stream's switch is no field (`isStreamSwitch`), so it is not described.
   *
   * @param method - a written method.
   * @param typeName - its params type's name.
   * @param context - the SDK model and its naming.
   * @returns one description per parameter, in the SDK model's order.
   */
  listUnwrittenMethodParams(
    method: IMethodModel,
    typeName: string,
    context: IGoTypeContext,
  ): string[] {
    const scope = this.toMethodScope(method, typeName);
    return [
      ...method.parameters
        .filter(({ excludedTargets }) => !excludedTargets.includes(goTarget))
        .filter((parameter) => !isStreamSwitch(method, parameter))
        .filter((parameter) => !this.isWrittenMethodParameter(parameter, method, scope, context))
        .map((parameter) => this.describeUnwrittenParam(parameter, scope, context)),
      ...this.paramHeaderService.listUnpinnedHeaders(method, scope.encoding, context),
    ];
  }

  /**
   * Describes a parameter v2 does not write: a list of a declared closed enum, or of an open enum
   * in a JSON body, by its named shape and reason, a query beside a body by its own, any other by
   * its location and wire name.
   */
  private describeUnwrittenParam(
    { location, wireName, type }: IParameterModel,
    scope: IGoParamsScope,
    context: IGoTypeContext,
  ): string {
    const listReason = this.paramHeaderService.describeEnumList(location, type, context);
    if (listReason !== null) {
      return `${location} parameter ${wireName}, ${listReason}`;
    }
    return location === ParameterLocation.query && scope.encoding !== GoParamsEncoding.query
      ? `query parameter ${wireName} beside a body (no pin shows one)`
      : `${location} parameter ${wireName}`;
  }

  /**
   * Whether v2 writes a method parameter: a positional string path argument, or a params field of
   * the struct's encoding whose type it writes. A client-managed, soft-required or
   * default-sending (`x-stainless-useDefault`) parameter is refused: no pin shows one.
   */
  private isWrittenMethodParameter(
    parameter: IParameterModel,
    method: IMethodModel,
    scope: IGoParamsScope,
    context: IGoTypeContext,
  ): boolean {
    if (parameter.isClientManaged || parameter.isSoftRequired || parameter.isDefaultSent) {
      return false;
    }
    if (parameter.location === ParameterLocation.path) {
      return (
        parameter.isPositional &&
        this.goTypeService.toParamsFieldType(parameter.type, true) === 'string'
      );
    }
    return (
      this.isFieldOfScope(parameter, method, scope) &&
      this.toParamsFieldType(parameter, scope, context) !== null
    );
  }

  /**
   * Whether a parameter is a field of the struct: a header field, a JSON or multipart body field,
   * or a query field of a query struct.
   */
  private isFieldOfScope(
    parameter: IParameterModel,
    method: IMethodModel,
    scope: IGoParamsScope,
  ): boolean {
    if (parameter.location === ParameterLocation.header) {
      return true;
    }
    if (parameter.location === ParameterLocation.query) {
      return scope.encoding === GoParamsEncoding.query;
    }
    const isWrittenEncoding =
      method.requestEncoding === RequestEncoding.json ||
      method.requestEncoding === RequestEncoding.multipart;
    return (
      parameter.location === ParameterLocation.body && !parameter.isPositional && isWrittenEncoding
    );
  }

  /**
   * Whether a field's Go type is a bare primitive, which alone has no `omitzero`: in all 30 of H's
   * required params fields outside the path, the 22 bare primitives have none and the 8 others have it
   * (`Kind SnapshotKind \`json:"kind,omitzero" api:"required"\``, H:instancesnapshot.go:70@8dd4897).
   *
   * @param goType - the field's Go type.
   * @returns whether it is a bare primitive.
   */
  isBarePrimitive(goType: string): boolean {
    return ['string', 'int64', 'float64', 'bool'].includes(goType);
  }

  /** A declared model, a map in a JSON body or the query string, or a JSON list. */
  private toContainerFieldType(
    field: IGoParamsField,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
    seen: readonly string[],
  ): string | null {
    const { type } = field;
    if (type.kind === TypeReferenceKind.model) {
      return this.goTypeService.isOpenEnumField(type, field.isRequired, encoding, context)
        ? this.goTypeService.qualifyModelName(type.name, type.name, context)
        : this.toModelFieldType(type.name, encoding, context, seen);
    }
    if (type.kind === TypeReferenceKind.object) {
      const isMapEncoding = [GoParamsEncoding.json, GoParamsEncoding.query].includes(encoding);
      return isMapEncoding ? this.goTypeService.toMapType(type, GoSurface.v2) : null;
    }
    return type.kind === TypeReferenceKind.array && encoding === GoParamsEncoding.json
      ? this.toListType(type.items, context, seen)
      : null;
  }

  /** A primitive: bare, `param.Opt[T]`, or a multipart file. */
  private toPrimitiveFieldType(field: IGoParamsField, encoding: GoParamsEncoding): string | null {
    const { type, isRequired } = field;
    if (type.kind !== TypeReferenceKind.primitive) {
      return null;
    }
    if (type.primitive === PrimitiveKind.file) {
      return this.toFileType(field, encoding);
    }
    const primitiveType = this.goTypeService.toParamsPrimitiveType(type, isRequired, encoding);
    if (primitiveType === null) {
      return null;
    }
    return isRequired && !type.isNullable ? primitiveType : `param.Opt[${primitiveType}]`;
  }

  /** A required, non-nullable binary file in a multipart body. */
  private toFileType(field: IGoParamsField, encoding: GoParamsEncoding): string | null {
    const { type } = field;
    const isWrittenFile =
      encoding === GoParamsEncoding.multipart &&
      field.isRequired &&
      !type.isNullable &&
      type.kind === TypeReferenceKind.primitive &&
      type.format === goBinaryFormat;
    return isWrittenFile ? fileType : null;
  }

  /** A required string constant in a JSON body. */
  private toConstantFieldType(
    field: IGoParamsField,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
  ): string | null {
    const typeName = this.goTypeService.toConstantTypeName(field.type, context.namingContext);
    const isWritten = typeName !== null && field.isRequired && encoding === GoParamsEncoding.json;
    return isWritten ? `constant.${typeName}` : null;
  }

  /** An inline string enum, outside a multipart body, named for the scope's owner. */
  private toInlineEnumType(
    field: IGoParamsField,
    scope: IGoParamsScope,
    context: IGoTypeContext,
  ): string | null {
    const { type } = field;
    if (
      type.kind !== TypeReferenceKind.enum ||
      scope.inlineEnumOwner === null ||
      scope.encoding === GoParamsEncoding.multipart
    ) {
      return null;
    }
    const typeName = `${scope.inlineEnumOwner}${this.responseTypeService.toFieldName(field.name, context)}`;
    return this.goTypeService.toEnumConstantNames(type, typeName, context) === null
      ? null
      : typeName;
  }

  /** A declared model: an object's params form in a JSON body, or an enum outside multipart. */
  private toModelFieldType(
    name: string,
    encoding: GoParamsEncoding,
    context: IGoTypeContext,
    seen: readonly string[],
  ): string | null {
    const definition = this.responseTypeService.findModel(name, context);
    const kind =
      definition === undefined ? null : this.responseTypeService.toModelKind(definition, context);
    const qualify = (goName: string): string =>
      this.goTypeService.qualifyModelName(goName, name, context);
    if (kind === GoModelKind.enum) {
      return encoding === GoParamsEncoding.multipart ? null : qualify(name);
    }
    const isWrittenForm =
      kind === GoModelKind.object &&
      definition !== undefined &&
      encoding === GoParamsEncoding.json &&
      this.isWrittenParamForm(definition, context, seen);
    return isWrittenForm ? qualify(this.goTypeService.toParamFormName(name)) : null;
  }

  /**
   * A JSON list of non-nullable primitives, inline string enums or declared object models' params
   * forms.
   */
  private toListType(
    items: TypeReference,
    context: IGoTypeContext,
    seen: readonly string[],
  ): string | null {
    if (items.isNullable) {
      return null;
    }
    if (items.kind === TypeReferenceKind.enum) {
      return items.primitive === PrimitiveKind.string ? '[]string' : null;
    }
    if (items.kind === TypeReferenceKind.model) {
      return this.toModelListType(items.name, context, seen);
    }
    const itemType = this.goTypeService.toPrimitiveType(items);
    return itemType === null ? null : `[]${itemType}`;
  }

  /** A JSON list of a declared object model's params form; a list of a declared enum is refused. */
  private toModelListType(
    name: string,
    context: IGoTypeContext,
    seen: readonly string[],
  ): string | null {
    const definition = this.responseTypeService.findModel(name, context);
    const isWrittenForm =
      definition !== undefined && this.isWrittenParamForm(definition, context, seen);
    return isWrittenForm
      ? `[]${this.goTypeService.qualifyModelName(this.goTypeService.toParamFormName(name), name, context)}`
      : null;
  }
}
