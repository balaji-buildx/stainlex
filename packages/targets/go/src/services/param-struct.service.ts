import {
  type IMethodModel,
  type IModelDefinition,
  type IParameterModel,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { orderGoFields } from '../constants/go-field-order.constant.js';
import { goRootPackageScope } from '../constants/go-target.constant.js';
import { listBodyFields, listRequestProperties } from '../constants/go-written-scope.constant.js';
import { GoModelKind } from '../enums/go-model-kind.enum.js';
import type { IGoDeclaredName } from '../interfaces/i-go-declared-name.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoStructField } from '../interfaces/i-go-struct-field.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoSourceService } from './go-source.service.js';
import type { GoTypeService } from './go-type.service.js';
import type { ResponseTypeService } from './response-type.service.js';

/**
 * Writes the v2 params structs: a method's `<Resource><Method>Params`, and a declared object
 * model's params form, `<Model>Param`, and says which params forms it writes.
 *
 * @remarks
 * - A params struct is its fields in `orderParamsFields` order, the embedded `paramObj`, then the
 *   shadow `MarshalJSON` and `UnmarshalJSON` (H:volume.go:151-169@8dd4897). A required primitive
 *   is bare with `api:"required"`, an optional one `param.Opt` with `omitzero`; a model field is
 *   its params form with `omitzero`, and `api:"required"` when required
 *   (H:ingress.go:216-217, instance.go:459-461@8dd4897).
 * - A params form (task 448, so `ToParam` has its type) is documented with the model's description,
 *   then "The property X is required." or "The properties A, B are required." naming its required
 *   fields (H:ingress.go:148, 206@8dd4897; after a description and a blank comment line in A,
 *   A:betamessage.go:1289, 1681-1682@80df704). It is written only when every property it sends is
 *   a non-nullable primitive or a model with a written params form; enums, unions, constants and
 *   the rest of the v2 params are task 449's.
 */
export class ParamStructService {
  /**
   * @param responseTypeService - says what a declared model is written as, and names fields.
   * @param goTypeService - writes the params field types.
   * @param goSourceService - aligns and wraps as gofmt does.
   */
  constructor(
    private readonly responseTypeService: ResponseTypeService,
    private readonly goTypeService: GoTypeService,
    private readonly goSourceService: GoSourceService,
  ) {}

  /**
   * Whether a declared object model's params form is written: every property it sends is a
   * non-nullable primitive, or a declared object model whose own params form is written.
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
    return (
      this.responseTypeService.toModelKind(definition, context) === GoModelKind.object &&
      !seen.includes(definition.name) &&
      listRequestProperties(definition.properties).every(({ type }) =>
        this.isWrittenParamFieldType(type, context, [...seen, definition.name]),
      )
    );
  }

  /**
   * Whether a params field's type is written: a primitive `GoTypeService` writes, or a declared
   * object model with a written params form.
   *
   * @param type - the field's type.
   * @param context - the SDK model and its naming.
   * @param seen - the models already on the path.
   * @returns whether it is written.
   */
  isWrittenParamFieldType(
    type: TypeReference,
    context: IGoTypeContext,
    seen: readonly string[] = [],
  ): boolean {
    if (type.kind !== TypeReferenceKind.model) {
      return this.goTypeService.toParamsFieldType(type, true) !== null;
    }
    const definition = this.responseTypeService.findModel(type.name, context);
    return (
      !type.isNullable &&
      definition !== undefined &&
      this.isWrittenParamForm(definition, context, seen)
    );
  }

  /**
   * Lists the names a params struct declares, for the name-clash check: its type in the root
   * package, and its fields, `MarshalJSON` and `UnmarshalJSON` on the type.
   *
   * @param typeName - the struct's name: `<Model>Param` or `<Resource><Method>Params`.
   * @param fieldNames - its fields' snake_case names.
   * @param context - the SDK model and its naming.
   * @param source - what declares it, for the description.
   * @returns the names.
   */
  listParamsStructNames(
    typeName: string,
    fieldNames: readonly string[],
    context: IGoTypeContext,
    source: string,
  ): IGoDeclaredName[] {
    return [
      { scope: goRootPackageScope, name: typeName, source },
      ...[
        ...fieldNames.map((name) => this.responseTypeService.toFieldName(name, context)),
        'MarshalJSON',
        'UnmarshalJSON',
      ].map((name) => ({ scope: `type ${typeName}`, name, source })),
    ];
  }

  /**
   * Writes a declared object model's params form.
   *
   * @param definition - a declared object model requests use, whose params form is written.
   * @param context - the SDK.
   * @returns the declarations.
   */
  renderParamForm(definition: IModelDefinition, context: IGoSdkContext): string {
    const properties = this.orderParamsFields(listRequestProperties(definition.properties));
    const requiredNames = properties
      .filter(({ isRequired }) => isRequired)
      .map(({ wireName }) => this.responseTypeService.toFieldName(wireName, context));
    const isOne = requiredNames.length === 1;
    const requiredLine =
      requiredNames.length === 0
        ? null
        : `The ${isOne ? 'property' : 'properties'} ${requiredNames.join(', ')} ${isOne ? 'is' : 'are'} required.`;
    const doc = [definition.description, requiredLine].filter((part) => part !== null);
    return this.renderParamsStruct(
      this.goTypeService.toParamFormName(definition.name),
      doc.length === 0 ? [] : this.goSourceService.wrapComment(doc.join('\n\n'), ''),
      properties.map((property) => this.toParamsField(property, property.wireName, context)),
    );
  }

  /**
   * Writes a method's params type.
   *
   * @param typeName - its name, `<Resource><Method>Params`.
   * @param method - a written method with JSON body fields.
   * @param context - the SDK.
   * @returns the declarations.
   */
  renderMethodParams(typeName: string, method: IMethodModel, context: IGoSdkContext): string {
    const fields = this.orderParamsFields(listBodyFields(method)).map((parameter) =>
      this.toParamsField(parameter, parameter.name, context),
    );
    return this.renderParamsStruct(typeName, [], fields);
  }

  /**
   * Orders a params struct's fields: the required ones, then the optional `param.Opt` primitives,
   * then the optional model fields; each group in `orderGoFields` order.
   *
   * @remarks
   * - The optional group is H's: in all 11 H params structs that mix optional `param.Opt` fields
   *   with other optional fields, the `param.Opt` ones come first, each run in wire order
   *   (`HealthCheckParam`: `FailureThreshold`…`Timeout`, then `Exec`, `HTTP`, `Tcp`, then `Type`,
   *   H:instance.go:449-462@8dd4897; task 448 review, I1).
   * - The required group keeps wire order with the `id`/`token` lead. When it mixes primitives and
   *   models its order is UNCONFIRMED: H's one such struct, `SetSnapshotScheduleRequestParam`
   *   (`interval` before `retention`), is in both wire and kind order, so `CardNewParams` writing
   *   `Limits` before `Name` rests on wire order alone.
   */
  private orderParamsFields<T extends IPropertyModel | IParameterModel>(fields: readonly T[]): T[] {
    const ordered = orderGoFields(fields);
    const isModel = ({ type }: T): boolean => type.kind === TypeReferenceKind.model;
    return [
      ...ordered.filter(({ isRequired }) => isRequired),
      ...ordered.filter((field) => !field.isRequired && !isModel(field)),
      ...ordered.filter((field) => !field.isRequired && isModel(field)),
    ];
  }

  /** A params struct, its `MarshalJSON` and `UnmarshalJSON`. */
  private renderParamsStruct(
    typeName: string,
    docLines: readonly string[],
    fields: readonly IGoStructField[],
  ): string {
    return [
      ...docLines,
      `type ${typeName} struct {`,
      ...this.goSourceService.renderStructFields(fields),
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

  /** A params field: its name, its type and its tags. */
  private toParamsField<T extends IPropertyModel | IParameterModel>(
    field: T,
    name: string,
    context: IGoSdkContext,
  ): IGoStructField {
    const { wireName, type, isRequired } = field;
    const isOmittedWhenZero = type.kind === TypeReferenceKind.model || !isRequired;
    return {
      description: field.description,
      cells: [
        this.responseTypeService.toFieldName(name, context),
        this.goTypeService.requireParamsFieldType(type, isRequired, `field ${wireName}`),
        `\`json:"${wireName}${isOmittedWhenZero ? ',omitzero' : ''}"${isRequired ? ' api:"required"' : ''}\``,
      ],
    };
  }
}
