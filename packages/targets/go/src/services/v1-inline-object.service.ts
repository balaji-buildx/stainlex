import {
  type IObjectTypeReference,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { orderGoFields } from '../constants/go-field-order.constant.js';
import { listResponseProperties } from '../constants/go-written-scope.constant.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { IGoV1InlineObject } from '../interfaces/i-go-v1-inline-object.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoTypeService } from './go-type.service.js';
import type { V1TypeService } from './v1-type.service.js';

/**
 * Says which inline objects of a v1 response v1 writes as structs of their own, and names them
 * (task 636 B3-v1): one rule for the writers, the name-clash check and the shape finder.
 *
 * @remarks
 * - **An inline object** (a schema no model declares, `$ref`'d or inline) is the struct
 *   `<Owner><Property>`: `AgencyGetResponseDataEntry` (O:agency.go:72, 94@f279718). A nullable one
 *   is the same struct, tagged `api:"nullable"` by its field (`LastKnownLocation`,
 *   O:arrivalanddeparture.go:281, 346@f279718).
 * - **A list of inline objects** is `[]<Owner><Singular>`, the item named after the property's
 *   singular (`Situations []ReferencesSituation`, O:shared/shared.go:12@f279718;
 *   `NearbyStopIDs []…NearbyStopID`, O:arrivalsanddeparturesforlocation.go:95@f279718); the item's
 *   own inline types are named under the plural, `ReferencesSituationsActiveWindow`,
 *   `ReferencesSituationsConsequencesConditionDetails` (O:shared/shared.go:116-273@f279718), its inline
 *   enums too (`DocumentRequiredDocumentUploadsStatus`, L:shared/shared.go:175, 244@008aeaf).
 * - Each is written only when every response field is one v1 writes; a union field in one is refused,
 *   as no pin shows one there and its registration would be missed. A nullable list item, a map,
 *   and an object composed by `allOf` stay refused.
 */
export class V1InlineObjectService {
  /**
   * @param v1TypeService - writes each field's type, which may be an inline object again.
   * @param goNamingService - names a list's item after its singular.
   * @param goTypeService - recognises a plain inline object.
   */
  constructor(
    private readonly v1TypeService: V1TypeService,
    private readonly goNamingService: GoNamingService,
    private readonly goTypeService: GoTypeService,
  ) {}

  /**
   * Finds the inline object a response property holds, plainly or as a list's items, when v1 writes
   * it.
   *
   * @param type - the property's type.
   * @param ownerName - the name its owner's inline types are named under.
   * @param propertyName - the property's wire name.
   * @param context - the SDK model and its naming.
   * @returns the struct, or `null` when the type holds no inline object v1 writes.
   */
  toInlineObject(
    type: TypeReference,
    ownerName: string,
    propertyName: string,
    context: IGoTypeContext,
  ): IGoV1InlineObject | null {
    const isList = type.kind === TypeReferenceKind.array;
    const objectType = isList ? type.items : type;
    if (!this.isInlineObject(objectType) || (isList && objectType.isNullable)) {
      return null;
    }
    const childOwnerName = this.v1TypeService.toInlineTypeName(ownerName, propertyName, context);
    const itemName = this.goNamingService.toListItemName(propertyName, context.namingContext);
    const isWritten = listResponseProperties(objectType.properties).every(
      (property) =>
        property.type.kind !== TypeReferenceKind.union &&
        this.v1TypeService.toResponseType(
          property.type,
          childOwnerName,
          property.wireName,
          context,
        ) !== null,
    );
    return isWritten
      ? {
          name: isList ? `${ownerName}${itemName}` : childOwnerName,
          ownerName: childOwnerName,
          type: objectType,
          isList,
        }
      : null;
  }

  /**
   * Lists the inline objects response properties hold, at every depth, each before its own, in
   * field order (O:shared/shared.go:116-402@f279718).
   *
   * @param properties - a struct's properties.
   * @param ownerName - the name the struct's inline types are named under.
   * @param context - the SDK model and its naming.
   * @returns the structs.
   */
  listInlineObjects(
    properties: readonly IPropertyModel[],
    ownerName: string,
    context: IGoTypeContext,
  ): IGoV1InlineObject[] {
    return orderGoFields(listResponseProperties(properties)).flatMap(({ type, wireName }) => {
      const inlineObject = this.toInlineObject(type, ownerName, wireName, context);
      return inlineObject === null
        ? []
        : [
            inlineObject,
            ...this.listInlineObjects(
              inlineObject.type.properties,
              inlineObject.ownerName,
              context,
            ),
          ];
    });
  }

  /** A plain inline object (`GoTypeService.isPlainInlineObject`), nullable or not. */
  private isInlineObject(type: TypeReference): type is IObjectTypeReference {
    return (
      type.kind === TypeReferenceKind.object &&
      this.goTypeService.isPlainInlineObject({ ...type, isNullable: false })
    );
  }
}
