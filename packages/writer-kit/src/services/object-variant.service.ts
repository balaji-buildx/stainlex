import {
  type IObjectConstraintsModel,
  type IObjectTypeReference,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IUnionPart } from '../interfaces/i-union-part.js';

/**
 * Merges the object variant a test value takes of a union an object composes into that object, so
 * the value is one object whose own properties win (T7, F35).
 *
 * @remarks
 * Stateless, and a fixed function of the types it is given (P3). How Stainless fills such a value is
 * UNCONFIRMED (D41); these rules are stainlex's own.
 */
export class ObjectVariantService {
  /**
   * Finds the union of objects an object composes, whose variants a test value merges in.
   *
   * @param source - the object.
   * @returns the first part no object can merge that is a union with an object variant, with its
   *   place among the parts, or `null` when there is none.
   */
  findObjectUnion(source: IComposedTypeSource): IUnionPart | null {
    const unionIndex = source.unmergedTypes.findIndex(
      (type) =>
        type.kind === TypeReferenceKind.union &&
        type.variants.some((variant) => variant.type.kind === TypeReferenceKind.object),
    );
    const union = source.unmergedTypes[unionIndex];
    return union?.kind === TypeReferenceKind.union ? { source, unionIndex, union } : null;
  }

  /**
   * Merges one object variant of a union the object composes into the object.
   *
   * @param source - the object, whose `unmergedTypes[unionIndex]` is the union.
   * @param unionIndex - where the union is among the object's parts no object can merge.
   * @param variant - the variant's object type.
   * @returns the object with the union replaced by the variant's fields:
   * - the variant's properties first, then the object's own; an own property of a name the variant
   *   also has replaces it in its place, required when either is, and takes a value that satisfies
   *   both (`intersectTypes`), even when it is optional;
   * - the variant's composed models and parts after the object's;
   * - both sets of object keywords, the strictest count of each winning; a name one side requires
   *   but does not declare, which the other side declares, is a required property, no longer
   *   undeclared.
   *
   * `null` when the object and the variant share a property no value can satisfy, which either
   * requires (`mergeProperties`): the variant is not an option of the object's value.
   */
  mergeVariant(
    source: IComposedTypeSource,
    unionIndex: number,
    variant: IObjectTypeReference,
  ): IComposedTypeSource | null {
    const properties = this.mergeProperties(variant.properties, source.properties);
    if (properties === null) {
      return null;
    }
    const combined = this.combineConstraints(source.objectConstraints, variant.objectConstraints);
    const declaredNames = properties.map(({ wireName }) => wireName);
    const undeclared = combined?.undeclaredRequired ?? [];
    return {
      properties: properties.map((property) =>
        undeclared.includes(property.wireName) ? { ...property, isRequired: true } : property,
      ),
      additionalProperties: source.additionalProperties,
      isClosed: source.isClosed || variant.isClosed,
      composedModels: [...source.composedModels, ...variant.composedModels],
      unmergedTypes: [
        ...source.unmergedTypes.filter((_type, index) => index !== unionIndex),
        ...variant.unmergedTypes,
      ],
      objectConstraints:
        combined === null
          ? null
          : {
              ...combined,
              undeclaredRequired: undeclared.filter((name) => !declaredNames.includes(name)),
            },
    };
  }

  /**
   * Merges the object's own properties into the variant's, as `mergeVariant` describes.
   *
   * @param variantProperties - the variant's properties, which come first.
   * @param ownProperties - the object's own properties.
   * @returns the merged properties, or `null` when a shared property is required and its two types
   *   have no value in common (`hasNoCommonValue`). Such a property that neither side requires is
   *   left out, as no value of it satisfies both.
   * @remarks
   * Found by the live-tail filters (D5 fix round): a group variant, `kind: 'group'`, merged with a
   * leaf variant, `kind: 'filter'`, gave a test value of a type TypeScript reduces to `never`, so
   * the leaf's fields were excess properties and the SDK's tests did not compile.
   */
  private mergeProperties(
    variantProperties: readonly IPropertyModel[],
    ownProperties: readonly IPropertyModel[],
  ): IPropertyModel[] | null {
    const properties: IPropertyModel[] = [...variantProperties];
    for (const own of ownProperties) {
      const index = properties.findIndex(({ wireName }) => wireName === own.wireName);
      const shadowed = properties[index];
      if (shadowed === undefined) {
        properties.push(own);
      } else if (!this.hasNoCommonValue(own.type, shadowed.type)) {
        properties[index] = {
          ...own,
          type: this.intersectTypes(own.type, shadowed.type),
          isRequired: own.isRequired || shadowed.isRequired,
        };
      } else if (own.isRequired || shadowed.isRequired) {
        return null;
      } else {
        properties.splice(index, 1);
      }
    }
    return properties;
  }

  /**
   * Whether two types of one property have no value in common: both are enums or constants whose
   * values do not overlap, and `null` is not valid for both.
   *
   * @param own - the object's type of the property.
   * @param variant - the variant's type of the property.
   * @returns `true` when no value satisfies both.
   */
  private hasNoCommonValue(own: TypeReference, variant: TypeReference): boolean {
    const ownValues = this.listLiteralValues(own);
    const variantValues = this.listLiteralValues(variant);
    return (
      ownValues !== null &&
      variantValues !== null &&
      !(own.isNullable && variant.isNullable) &&
      !ownValues.some((value) => variantValues.includes(value))
    );
  }

  /** Lists the values an enum or a constant allows, or `null` for any other type. */
  private listLiteralValues(type: TypeReference): ReadonlyArray<string | number | boolean> | null {
    if (type.kind === TypeReferenceKind.enum) {
      return type.members.map(({ value }) => value);
    }
    return type.kind === TypeReferenceKind.constant ? [type.value] : null;
  }

  /**
   * Types a property the object and the variant both declare: an `allOf` of the two scalars, whose
   * value `ITestValueTypeReader.resolveScalarComposition` proves; the variant's enum or constant,
   * which narrows the object's; else the object's own type.
   */
  private intersectTypes(own: TypeReference, variant: TypeReference): TypeReference {
    if (variant.kind === TypeReferenceKind.enum || variant.kind === TypeReferenceKind.constant) {
      return variant;
    }
    if (own.kind !== TypeReferenceKind.primitive || variant.kind !== TypeReferenceKind.primitive) {
      return own;
    }
    return {
      kind: TypeReferenceKind.object,
      properties: [],
      additionalProperties: null,
      isClosed: false,
      composedModels: [],
      unmergedTypes: [own, variant],
      objectConstraints: null,
      isNullable: own.isNullable && variant.isNullable,
      description: null,
      isEmptyObject: false,
      nestedName: null,
      namingOverrides: [],
      hasArraySuffix: false,
    };
  }

  /** Combines two sets of object keywords: every set of each, and the strictest counts. */
  private combineConstraints(
    first: IObjectConstraintsModel | null,
    second: IObjectConstraintsModel | null,
  ): IObjectConstraintsModel | null {
    if (first === null || second === null) {
      return first ?? second;
    }
    return {
      minProperties: this.pickCount(first.minProperties, second.minProperties, Math.max),
      maxProperties: this.pickCount(first.maxProperties, second.maxProperties, Math.min),
      undeclaredRequired: [...first.undeclaredRequired, ...second.undeclaredRequired],
      requiredAlternatives: [...first.requiredAlternatives, ...second.requiredAlternatives],
      forbiddenSets: [...first.forbiddenSets, ...second.forbiddenSets],
      composedRequired: [...first.composedRequired, ...second.composedRequired],
    };
  }

  /** Picks one of two counts with `pick`, or the one stated when only one is. */
  private pickCount(
    first: number | null,
    second: number | null,
    pick: (left: number, right: number) => number,
  ): number | null {
    return first === null || second === null ? (first ?? second) : pick(first, second);
  }
}
