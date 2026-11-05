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
   */
  mergeVariant(
    source: IComposedTypeSource,
    unionIndex: number,
    variant: IObjectTypeReference,
  ): IComposedTypeSource {
    const properties: IPropertyModel[] = [...variant.properties];
    for (const own of source.properties) {
      const index = properties.findIndex(({ wireName }) => wireName === own.wireName);
      const shadowed = properties[index];
      if (shadowed === undefined) {
        properties.push(own);
      } else {
        properties[index] = {
          ...own,
          type: this.intersectTypes(own.type, shadowed.type),
          isRequired: own.isRequired || shadowed.isRequired,
        };
      }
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
   * Types a property the object and the variant both declare: an `allOf` of the two scalars, whose
   * value `ComposedTypeService.resolveScalarComposition` proves; the variant's enum or constant,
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
