import {
  type IPropertyModel,
  type IUnionTypeReference,
  noValueConstraints,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestObjectValue } from '../interfaces/i-test-object-value.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { ScalarValueService } from './scalar-value.service.js';
import type { TypePositionService } from './type-position.service.js';

/**
 * The characters appended to a string to take it outside another variant's pattern, in the order
 * tried. A space comes last: a header value loses a trailing space on the way (D3 m1). None is `/`,
 * `?`, `#` or `%`, which a URL reads as structure. Stainlex's own list, UNCONFIRMED against
 * Stainless.
 */
const outsideCharacters: readonly string[] = ['.', '~', '-', '_', '0', 'a', 'A', ' '];

/**
 * The key of the one entry a map is given so its value fits one variant alone. Stainlex's own,
 * UNCONFIRMED against Stainless. `propertyNames` is not modelled (`Unsupported/PropertyNames`), so on a
 * map whose names have a pattern the key may be refused, which the matcher cannot see (D3 m3).
 */
const mapEntryKey = 'key';

/**
 * Lists the values a test can try for one variant of a `oneOf`, so one is found that matches that
 * variant alone (T8b). The value the variant was derived as comes first, so a union that is already
 * exclusive is written as before.
 *
 * @remarks
 * After it, in this order:
 * - an object's value with its required entries only;
 * - that value plus one optional enum or constant property of the variant, each in turn (a
 *   `target: 'ip'` that only one variant allows);
 * - for a map, that value plus one entry, `key`, whose value is the map's own;
 * - for a string, the value padded with `x` to one past another variant's `maxLength`, within its own;
 * - for a string, the value with one character outside another variant's pattern appended
 *   (`outsideCharacters`).
 *
 * Each candidate is a fixed function of the value and the types (P3); `TestValueVariantService`
 * keeps the first that matches its own variant and no other. Every strategy is stainlex's own,
 * UNCONFIRMED against Stainless.
 */
export class TestValueCandidateService {
  /**
   * @param scalarValueService - derives an enum's first member.
   * @param typePositionService - names the model a variant is filled from.
   */
  constructor(
    private readonly scalarValueService: ScalarValueService,
    private readonly typePositionService: TypePositionService,
  ) {}

  /**
   * Lists the candidates for one variant.
   *
   * @param value - the value the variant was derived as.
   * @param variantIndex - the variant's place in the union.
   * @param union - the union, whose other variants a string is moved away from.
   * @param scope - where the value is written, and the writer a map entry's value is derived with.
   * @returns the candidates, `value` first.
   */
  listCandidates(
    value: TestValue,
    variantIndex: number,
    union: IUnionTypeReference,
    scope: ITestValueScope,
  ): TestValue[] {
    const variantType = union.variants[variantIndex]?.type;
    const inner = value.kind === TestValueKind.ambiguous ? value.value : value;
    if (variantType === undefined) {
      return [value];
    }
    if (inner.kind === TestValueKind.object) {
      return [value, ...this.listObjectCandidates(inner, variantType, scope)];
    }
    const isText = inner.kind === TestValueKind.scalar && typeof inner.value === 'string';
    return isText && variantType.kind === TypeReferenceKind.primitive
      ? [value, ...this.listTextCandidates(String(inner.value), variantIndex, union)]
      : [value];
  }

  /**
   * Lists an object variant's candidates: its required entries alone, then with each optional enum
   * or constant property added, then, for a map, with one entry added.
   */
  private listObjectCandidates(
    value: ITestObjectValue,
    variantType: TypeReference,
    scope: ITestValueScope,
  ): TestValue[] {
    const required = value.entries.filter(({ isOptional }) => !isOptional);
    const requiredNames = required.map(({ wireName }) => wireName);
    const properties = this.listVariantProperties(variantType, scope);
    const literalEntries = properties.flatMap((property) => {
      const literal = requiredNames.includes(property.wireName)
        ? null
        : this.deriveLiteral(property.type);
      return literal === null
        ? []
        : [{ wireName: property.wireName, value: literal, isOptional: true }];
    });
    const mapEntry = this.deriveMapEntry(variantType, properties, scope);
    const added = mapEntry === null ? literalEntries : [...literalEntries, mapEntry];
    const candidates = added.map((entry) => this.toObject([...required, entry]));
    return required.length < value.entries.length
      ? [this.toObject(required), ...candidates]
      : candidates;
  }

  /**
   * Lists a string variant's candidates: padded past each other variant's `maxLength`, then with a
   * character appended that may fall outside each other variant's pattern, lengths counted by code
   * point as a schema counts them (D3 m2). Only primitive variants are read as "other": a model that
   * aliases a constrained string is not, and a value it also matches is left to U1.
   */
  private listTextCandidates(
    text: string,
    variantIndex: number,
    union: IUnionTypeReference,
  ): TestValue[] {
    const ownType = union.variants[variantIndex]?.type;
    const ownMaximum =
      ownType?.kind === TypeReferenceKind.primitive
        ? (ownType.constraints?.maxLength ?? Infinity)
        : Infinity;
    const others = union.variants.flatMap(({ type }, index) =>
      index !== variantIndex && type.kind === TypeReferenceKind.primitive
        ? [type.constraints ?? noValueConstraints]
        : [],
    );
    const characters = Array.from(text);
    const padded = others.flatMap(({ maxLength }) =>
      maxLength !== null && maxLength + 1 <= ownMaximum && characters.length <= maxLength
        ? [text + 'x'.repeat(maxLength + 1 - characters.length)]
        : [],
    );
    const hasOtherPattern = others.some(({ pattern }) => pattern !== null);
    const kept = characters.length < ownMaximum ? text : characters.slice(0, -1).join('');
    const appended = hasOtherPattern
      ? outsideCharacters.map((character) => `${kept}${character}`)
      : [];
    return [...padded, ...appended].map((candidate) => ({
      kind: TestValueKind.scalar,
      value: candidate,
    }));
  }

  /**
   * Lists the properties of an object variant: an object's own, or a declared model's as the test
   * fills it (its params model in a request scope); none for any other variant.
   */
  private listVariantProperties(
    variantType: TypeReference,
    scope: ITestValueScope,
  ): readonly IPropertyModel[] {
    if (variantType.kind === TypeReferenceKind.object) {
      return variantType.properties;
    }
    if (variantType.kind !== TypeReferenceKind.model) {
      return [];
    }
    const name = this.typePositionService.resolveModelName(variantType.name, scope.typeScope);
    return scope.typeScope.definitions.get(name)?.properties ?? [];
  }

  /** Derives an enum's first member or a constant's value, or `null` for any other type. */
  private deriveLiteral(type: TypeReference): TestValue | null {
    if (type.kind === TypeReferenceKind.enum) {
      return { kind: TestValueKind.scalar, value: this.scalarValueService.deriveEnumValue(type) };
    }
    return type.kind === TypeReferenceKind.constant
      ? { kind: TestValueKind.scalar, value: type.value }
      : null;
  }

  /**
   * Derives the one entry a map variant is given, its value the map's own, against a scratch
   * findings collector: `null` for a variant that is not a map, or whose value records a shape.
   *
   * @remarks
   * This derives the map's item type once more than the m6 bound counts: a `oneOf` of maps whose
   * item type is again a `oneOf` of maps costs two derivations per level (D3 m5). Rare, and left as
   * is.
   */
  private deriveMapEntry(
    variantType: TypeReference,
    properties: readonly IPropertyModel[],
    scope: ITestValueScope,
  ): ITestValueEntry | null {
    const itemType = this.findMapItemType(variantType, properties);
    if (itemType === null) {
      return null;
    }
    const findings: ITestValueFindings = { shapes: [], subject: mapEntryKey, specPointer: null };
    const value = scope.renderer.deriveValue(itemType, mapEntryKey, {
      ...scope,
      findings,
    });
    return value === null || findings.shapes.length > 0
      ? null
      : { wireName: mapEntryKey, value, isOptional: true };
  }

  /**
   * Finds the type of a map variant's values: an object with no properties whose
   * `additionalProperties` is typed, not `unknown`, which any value would match.
   */
  private findMapItemType(
    variantType: TypeReference,
    properties: readonly IPropertyModel[],
  ): TypeReference | null {
    const itemType =
      variantType.kind === TypeReferenceKind.object ? variantType.additionalProperties : null;
    const isUnknown =
      itemType?.kind === TypeReferenceKind.primitive &&
      itemType.primitive === PrimitiveKind.unknown;
    return itemType === null || isUnknown || properties.length > 0 ? null : itemType;
  }

  /** Builds an object value of the entries given. */
  private toObject(entries: readonly ITestValueEntry[]): TestValue {
    return { kind: TestValueKind.object, entries };
  }
}
