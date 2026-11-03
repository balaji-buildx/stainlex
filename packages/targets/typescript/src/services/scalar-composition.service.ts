import { PrimitiveKind, type TypeReference, TypeReferenceKind } from '@stainlex/sdk-model';

import type { IComposedPart } from '../interfaces/i-composed-part.js';
import type { IScalarComposition } from '../interfaces/i-scalar-composition.js';

/**
 * Decides what a composition (`allOf`) with a scalar part is, so the type writer's intersection
 * `A & B`, the test value and the refusal of what no value satisfies read one rule.
 *
 * @remarks
 * Every method is pure: it reads what it is given and keeps no state.
 */
export class ScalarCompositionService {
  /**
   * Decides what a composition with a scalar part is: the one primitive or constant that satisfies
   * every part (the intersection the type is written as), or why none is proved. This is the only
   * place a composition of scalars is decided; the test value writer and the refusal both read it.
   *
   * @param parts - the parts the composition is written as, `ComposedTypeService.listPartMembers`.
   * @returns the outcome, or `null` when no part is a primitive, an enum or a constant, so the
   *   composition is an object as usual.
   */
  resolveScalarComposition(parts: readonly IComposedPart[]): IScalarComposition | null {
    const valueTypes = parts.flatMap((part) => part.valueTypes);
    const scalars = valueTypes.filter((type) => this.isScalarType(type));
    if (scalars.length === 0) {
      return null;
    }
    const hasMembers = parts.some(
      ({ properties, additionalProperties }) =>
        properties.length > 0 || additionalProperties !== null,
    );
    const constrainingTypes = valueTypes.filter((type) => !this.isEmptyObject(type));
    if (hasMembers || scalars.length < constrainingTypes.length) {
      return {
        valueType: null,
        refusal: 'a scalar is composed with an object, array, union or model part',
      };
    }
    return this.narrowScalars(scalars);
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
      return { valueType: scalars[0] ?? null, refusal: null };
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
