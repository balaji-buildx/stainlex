import {
  type IEnumTypeReference,
  type IParameterModel,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoV1EnumUse } from '../interfaces/i-go-v1-enum-use.js';
import type { GoNamingService } from './go-naming.service.js';
import type { V1TypeService } from './v1-type.service.js';

/**
 * Names and types the inline enums a v1 params field declares, its own or its list's items (457-E):
 * one rule for the type and struct writers, the name-clash check and the `Go/NameNotAllowed` findings.
 *
 * @remarks
 * - **An inline enum** is `<Owner><Property>` (O:reportproblemwithstop.go:74@f279718), documented
 *   with its field's description.
 * - **A list of inline enums** is `[]<Owner><Singular>`, in a query (`EventTypes
 *   param.Field[[]EventListParamsEventType]` tagged `query:"event_types"`, L:event.go:776@008aeaf) and
 *   in a JSON body (`[]EventSubscriptionNewParamsEventType`, L:eventsubscription.go:236@008aeaf), the
 *   item named after the field's singular through `GoNamingService.toListItemName` (`status_reasons`
 *   gives `StatusReason`, L:accountholder.go:3321@008aeaf; `status` stays `Status`,
 *   K:message.go:1389@4b86a0d; `days` gives `ScheduleDay` in a params form,
 *   K:schedule.go:247@4b86a0d). The field keeps its own description, and the enum takes the items'
 *   (L:event.go:775,794-922@008aeaf) or none (K:message.go:1388,1454@4b86a0d); the SDK model carries
 *   no items' description, so the enum is written undocumented. A query list is sent as the query
 *   settings' array format, `kinds=a,b` by default (L:event.go:786-792@008aeaf).
 * - A list of nullable enums has no pin, so it is refused.
 */
export class V1InlineEnumService {
  /**
   * @param v1TypeService - names a field's inline type and an enum's constants.
   * @param goNamingService - names a list's item after its singular.
   */
  constructor(
    private readonly v1TypeService: V1TypeService,
    private readonly goNamingService: GoNamingService,
  ) {}

  /**
   * Writes the Go type of a field's inline enum: `<Owner><Property>`, or `[]<Owner><Singular>` for a
   * list of them.
   *
   * @param type - the field's type.
   * @param ownerName - the name its owner's inline types are named under.
   * @param propertyName - the field's snake_case name.
   * @param context - the SDK model and its naming.
   * @returns the Go type, or `null` when the field declares no inline enum or v1 cannot write it (a
   *   nullable list item, or a value with no observed Go name).
   */
  toEnumType(
    type: TypeReference,
    ownerName: string,
    propertyName: string,
    context: IGoTypeContext,
  ): string | null {
    const enumUse = this.toEnumUse(type, ownerName, propertyName, context);
    if (enumUse === null) {
      return null;
    }
    const isList = type.kind === TypeReferenceKind.array;
    const isWritten =
      !(isList && enumUse.type.isNullable) &&
      this.v1TypeService.toEnumConstantNames(enumUse.type, enumUse.enumName, context) !== null;
    if (!isWritten) {
      return null;
    }
    return isList ? `[]${enumUse.enumName}` : enumUse.enumName;
  }

  /**
   * Lists the inline enums a params struct's fields declare, in the order given: each field's own
   * enum, documented with its description, and each list's items, undocumented.
   *
   * @param fields - a method's body or query fields, or a model's properties.
   * @param ownerName - the name the struct's inline types are named under.
   * @param context - the SDK model and its naming.
   * @returns the enums, one per field that declares one.
   */
  listInlineEnums(
    fields: ReadonlyArray<IParameterModel | IPropertyModel>,
    ownerName: string,
    context: IGoTypeContext,
  ): IGoV1EnumUse[] {
    return fields.flatMap((field) => {
      const { type, specPointer } = field;
      const fieldName = 'name' in field ? field.name : field.wireName;
      const description = type.kind === TypeReferenceKind.array ? null : field.description;
      const enumUse = this.toEnumUse(type, ownerName, fieldName, context);
      return enumUse === null ? [] : [{ ...enumUse, specPointer, description }];
    });
  }

  /**
   * Names the inline enums a params struct's fields declare, for the name-clash check: a field's own
   * enum and a list's items can take one name (`kind` and `kinds` both give `<Owner>Kind`).
   *
   * @param fields - a method's body or query fields, or a model's properties.
   * @param ownerName - the name the struct's inline types are named under.
   * @param context - the SDK model and its naming.
   * @returns the enums' Go type names, in the order given.
   */
  listEnumNames(
    fields: ReadonlyArray<IParameterModel | IPropertyModel>,
    ownerName: string,
    context: IGoTypeContext,
  ): string[] {
    return this.listInlineEnums(fields, ownerName, context).map(({ enumName }) => enumName);
  }

  /**
   * The inline enum a field's type declares, itself or as a list's items, named for the field; with
   * no spec pointer or description, which `listInlineEnums` takes from the field.
   */
  private toEnumUse(
    type: TypeReference,
    ownerName: string,
    propertyName: string,
    context: IGoTypeContext,
  ): IGoV1EnumUse | null {
    const enumType = this.findEnum(type);
    if (enumType === null) {
      return null;
    }
    const enumName =
      type.kind === TypeReferenceKind.array
        ? `${ownerName}${this.goNamingService.toListItemName(propertyName, context.namingContext)}`
        : this.v1TypeService.toInlineTypeName(ownerName, propertyName, context);
    return { type: enumType, enumName, specPointer: null, description: null };
  }

  /** The enum a type is, or a list's items are. */
  private findEnum(type: TypeReference): IEnumTypeReference | null {
    const element = type.kind === TypeReferenceKind.array ? type.items : type;
    return element.kind === TypeReferenceKind.enum ? element : null;
  }
}
