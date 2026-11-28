import { isDeepStrictEqual } from 'node:util';

import {
  type IArrayTypeReference,
  type IPrimitiveTypeReference,
  mergeStrictestConstraints,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import type { IScalarComposition } from '@stainlex/writer-kit';

import type { IComposedPart } from '../interfaces/i-composed-part.js';

/**
 * Decides what a composition (`allOf`) with a scalar part, of lists, or with a non-object part is,
 * so the type writer's intersection `A & B`, the test value and the refusal of what no value
 * satisfies read one rule.
 *
 * @remarks
 * Every method is pure: it reads what it is given and keeps no state.
 */
export class ScalarCompositionService {
  /**
   * Decides what a composition with a scalar part, or of lists, or with a part no object literal
   * satisfies, is: the one primitive, constant or list that satisfies every part (the intersection
   * the type is written as), or why none is proved. This is the only place such a composition is
   * decided; the test value writer and the refusal both read it.
   *
   * @param parts - the parts the composition is written as, `ComposedTypeService.listPartMembers`.
   * @returns the outcome, or `null` when every part is object-shaped, so the composition is an
   *   object as usual.
   */
  resolveScalarComposition(parts: readonly IComposedPart[]): IScalarComposition | null {
    const valueTypes = parts.flatMap((part) => part.valueTypes);
    const scalars = valueTypes.filter((type) => this.isScalarType(type));
    const hasMembers = parts.some(
      ({ properties, additionalProperties }) =>
        properties.length > 0 || additionalProperties !== null,
    );
    const constrainingTypes = valueTypes.filter((type) => !this.isEmptyObject(type));
    if (scalars.length === 0) {
      return this.resolveWithoutScalars(constrainingTypes, hasMembers);
    }
    if (hasMembers || scalars.length < constrainingTypes.length) {
      return {
        valueType: null,
        refusal: 'a scalar is composed with an object, array, union or model part',
        hasNoDerivation: true,
      };
    }
    return this.narrowScalars(scalars);
  }

  /**
   * Decides a composition with no scalar part: lists only are one list (`narrowLists`), a list
   * beside own properties is refused, and any other part that is not an object (a union of
   * non-objects, a list beside a union) is refused, because no object literal satisfies it.
   *
   * @param constrainingTypes - the parts' types that say something about a value.
   * @param hasMembers - whether some part declares properties or extra properties.
   * @returns the outcome, or `null` when every part is object-shaped, so it is an object as usual.
   */
  private resolveWithoutScalars(
    constrainingTypes: readonly TypeReference[],
    hasMembers: boolean,
  ): IScalarComposition | null {
    const lists = constrainingTypes.filter(
      (type): type is IArrayTypeReference => type.kind === TypeReferenceKind.array,
    );
    const [first] = lists;
    if (first !== undefined && lists.length === constrainingTypes.length) {
      return hasMembers
        ? { valueType: null, refusal: 'a list is composed with own properties' }
        : this.narrowLists(first, lists);
    }
    return constrainingTypes.every((type) => this.isObjectShaped(type))
      ? null
      : { valueType: null, refusal: 'its parts are not all objects, lists or scalars' };
  }

  /**
   * Whether a part is written as an object literal: an object, a reference to a declared model
   * (an alias of an object model is followed to its target before it reaches here, and a model this
   * rule cannot resolve is not refused, as before), or a union whose every variant is one of those,
   * which spreads into the literal.
   */
  private isObjectShaped(type: TypeReference): boolean {
    if (type.kind === TypeReferenceKind.object || type.kind === TypeReferenceKind.model) {
      return true;
    }
    return (
      type.kind === TypeReferenceKind.union &&
      type.variants.every(
        ({ type: variant }) =>
          variant.kind === TypeReferenceKind.object || variant.kind === TypeReferenceKind.model,
      )
    );
  }

  /**
   * An item type as the same-type rule compares it: an inline object without its own description,
   * which documents the schema and does not change what value satisfies it (task 432 added it to the
   * SDK model; the TypeScript writer does not read it).
   */
  private withoutDescription(type: TypeReference): TypeReference {
    return type.kind === TypeReferenceKind.object ? { ...type, description: null } : type;
  }

  /**
   * Finds the one list of an intersection of lists (`A[] & B[]`): every part's items must be scalars
   * that one item satisfies (`narrowScalars`), or the one same type (`A[] & A[]`, whose items are
   * `A`), and the list has at least the largest `minItems` and at most the smallest `maxItems` of
   * the parts, so a test value respects each part (F35, D41). Items that are neither are not proved
   * satisfiable together. The same-type rule is stainlex's own, UNCONFIRMED against Stainless
   * (task 500): an item that satisfies one of two identical schemas satisfies both.
   *
   * @param first - the first array part, whose other fields the list keeps.
   * @param lists - every array part of the composition, `first` included.
   */
  private narrowLists(
    first: IArrayTypeReference,
    lists: readonly IArrayTypeReference[],
  ): IScalarComposition {
    const items = lists.map((list) => list.items);
    const firstItems = this.withoutDescription(first.items);
    const isSameItemType = items.every((type) =>
      isDeepStrictEqual(this.withoutDescription(type), firstItems),
    );
    if (!isSameItemType && !items.every((type) => this.isScalarType(type))) {
      return {
        valueType: null,
        refusal: 'its list parts have items that are not all scalars or the same type',
      };
    }
    const narrowed = isSameItemType
      ? { valueType: first.items, refusal: null }
      : this.narrowScalars(items);
    if (narrowed.valueType === null) {
      return { valueType: null, refusal: `its list parts' items conflict: ${narrowed.refusal}` };
    }
    const minimums = lists.flatMap(({ minItems }) => (minItems === null ? [] : [minItems]));
    const maximums = lists.flatMap(({ maxItems }) => (maxItems === null ? [] : [maxItems]));
    return {
      valueType: {
        ...first,
        items: narrowed.valueType,
        minItems: minimums.length === 0 ? null : Math.max(...minimums),
        maxItems: maximums.length === 0 ? null : Math.min(...maximums),
      },
      refusal: null,
    };
  }

  /**
   * Finds the one value of an intersection of scalars: they must be one primitive kind, and the
   * enums and constants among them must share a value, the first of the first literal part's.
   */
  private narrowScalars(scalars: readonly TypeReference[]): IScalarComposition {
    const kinds = new Set(scalars.map((type) => this.toPrimitiveKind(type)));
    if (kinds.size > 1) {
      return { valueType: null, refusal: 'its scalar parts are of different types' };
    }
    const literalSets = scalars.flatMap((type) => {
      if (type.kind === TypeReferenceKind.enum) {
        return [type.members.map(({ value }) => value)];
      }
      return type.kind === TypeReferenceKind.constant ? [[type.value]] : [];
    });
    const [firstSet] = literalSets;
    if (firstSet === undefined) {
      return this.mergePrimitives(
        scalars.filter((type) => type.kind === TypeReferenceKind.primitive),
      );
    }
    const [value] = firstSet.filter((candidate) =>
      literalSets.every((set) => set.includes(candidate)),
    );
    return value === undefined
      ? { valueType: null, refusal: 'its enums and constants share no value' }
      : {
          valueType: {
            kind: TypeReferenceKind.constant,
            value,
            isNullable: false,
            isNominal: false,
            isAutoFilled: false,
          },
          refusal: null,
        };
  }

  /**
   * Merges the primitives of an intersection into the one primitive every part is satisfied by: the
   * strictest bounds and lengths of them all (`mergeStrictestConstraints`), so a test value respects
   * each part (F35, D41). Two different formats or patterns are not proved satisfiable together.
   */
  private mergePrimitives(primitives: readonly IPrimitiveTypeReference[]): IScalarComposition {
    const [first] = primitives;
    const formats = new Set(primitives.flatMap(({ format }) => (format === null ? [] : [format])));
    const constraints = primitives.flatMap((type) =>
      type.constraints === null ? [] : [type.constraints],
    );
    const patterns = new Set(
      constraints.flatMap(({ pattern }) => (pattern === null ? [] : [pattern])),
    );
    if (first === undefined || formats.size > 1 || patterns.size > 1) {
      return { valueType: null, refusal: 'its scalar parts have different formats or patterns' };
    }
    return {
      valueType: {
        ...first,
        primitive: primitives.some(({ primitive }) => primitive === PrimitiveKind.integer)
          ? PrimitiveKind.integer
          : first.primitive,
        format: [...formats][0] ?? null,
        constraints: mergeStrictestConstraints(constraints, [...patterns][0] ?? null),
      },
      refusal: null,
    };
  }

  /**
   * Names the TypeScript type a scalar part is: integers and numbers are both `number`.
   */
  private toPrimitiveKind(type: TypeReference): string {
    const kind =
      type.kind === TypeReferenceKind.primitive || type.kind === TypeReferenceKind.enum
        ? type.primitive
        : typeof (type.kind === TypeReferenceKind.constant ? type.value : '');
    return kind === PrimitiveKind.integer ? PrimitiveKind.number : kind;
  }

  /**
   * Whether a type is an `x-stainless-empty-object`, which says nothing about a value: `string & {}`
   * is the string.
   */
  private isEmptyObject(type: TypeReference): boolean {
    return type.kind === TypeReferenceKind.object && type.isEmptyObject;
  }

  /**
   * Whether a type is a primitive, an enum or a constant.
   */
  private isScalarType(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.primitive ||
      type.kind === TypeReferenceKind.enum ||
      type.kind === TypeReferenceKind.constant
    );
  }
}
