import { DiagnosticSeverity, type IDiagnosticLocation } from '@stainlex/diagnostics';

import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { INestedNameSource } from '../interfaces/i-nested-name-source.js';
import type { INestedNamingScope } from '../interfaces/i-nested-naming-scope.js';
import type { ISchemaContext } from '../interfaces/i-schema-context.js';
import type { IPropertyModel } from '../interfaces/i-property-model.js';
import type { TypeReference } from '../interfaces/i-type-reference.js';
import type { IUnionVariantModel } from '../interfaces/i-union-variant-model.js';
import type { ModelNamingService } from './model-naming.service.js';

/** The first suffix a clashing nested name gets: `Scope2` (UNCONFIRMED, D38). */
const firstFallbackSuffix = 2;

/** A name that can start a type: a letter, `_` or `$` first. */
const typeStartPattern = /^[A-Za-z_$]/;

/**
 * The word `x-stainless-typescript-use-array-suffix` adds to an array item's name, as a snake_case
 * word so the casing applies to it: `request` gives `RequestItem` (erratum 33-R2).
 */
const arraySuffixWord = '_item';

/**
 * Names the inline objects nested in a named type (F7: nested types under their parent,
 * `<Parent><Property>`), never with a name that would clash.
 *
 * @remarks
 * A nested name a sibling or an ancestor already has, or a type name a writer reserves for members
 * (`ISdkModelSource.reservedTypeNames`), gets the next free `<name><n>` from 2, with
 * `Name/Collision` (Warning) saying which it clashed with.
 */
export class NestedTypeNamingService {
  /**
   * @param modelNamingService - cases and singularises each property name.
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

  /**
   * Starts naming the nested types of one named type.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param location - where the named type is declared, for a collision's finding.
   * @param context - the SDK's casing, the reserved type names and the collector, which receives
   *   `Name/Collision` for a nested name that would clash.
   * @returns the scope `nameNestedType` and `nameNestedProperties` take.
   */
  createNestedScope(
    rootName: string,
    location: IDiagnosticLocation,
    {
      casing,
      reservedTypeNames,
      collector,
    }: Pick<ISchemaContext, 'casing' | 'reservedTypeNames' | 'collector'>,
  ): INestedNamingScope {
    return {
      parentNames: [rootName],
      casing,
      reservedTypeNames,
      reportCollision: ({ parentNames, name, fallback, clash, isVariant }): void => {
        collector.add({
          code: 'Name/Collision',
          severity: DiagnosticSeverity.warning,
          message: `The nested type ${[...parentNames, name].join('.')} would have the name of ${clash}, so it is named ${fallback}.`,
          location,
          target: null,
          fix: isVariant
            ? 'Rename one of the union variants, for example with x-stainless-variantName.'
            : 'Rename one of the properties.',
        });
      },
    };
  }

  /**
   * Names the inline objects nested in one property of a named type, at every depth (F7: nested
   * types under their parent, `<Parent><Property>`).
   *
   * @param type - the property's type.
   * @param wireName - the property's name, which names an object it holds.
   * @param scope - the names down to the property's owner, the casing and the collision reporter.
   * @param takenNames - the names the owner's other nested types already have, which this one joins.
   * @returns the type with each nested object's `nestedName` set. An array item is named after the
   *   property's singular (`scopes` gives `Scope`; UNCONFIRMED, D38, as OpenAI's
   *   `ChatCompletion.Choice`), plus `Item` when the item's schema has
   *   `x-stainless-typescript-use-array-suffix` (`Request.RequestItem`, erratum 33-R2). A name a
   *   sibling or an ancestor already has, or one a writer reserves for members
   *   (`scope.reservedTypeNames`), would make the nested type clash, be unreachable or hide the
   *   global, so the next free `<name><n>` from 2 is used, with `Name/Collision`. An inline object
   *   that is a union's variant is named after the variant (`Parent.Card`), as written
   *   (`x-stainless-variantName`, title, component name, `UnionVariant<n>`; UNCONFIRMED, D38). An
   *   `x-stainless-empty-object` object is named like any other (`EveryoneRule.Everyone`, erratum
   *   39-R1; evidence CF, `typescript-output-observed.md`: good evidence for the shape, compared
   *   with a nearby public spec, `cloudflare/api-schemas` at 37e7a4ae; not for a name taken from a
   *   `title`), so it is a named empty interface; a map and a name that cannot start a type stay
   *   unnamed.
   */
  nameNestedType(
    type: TypeReference,
    wireName: string,
    scope: INestedNamingScope,
    takenNames: string[],
  ): TypeReference {
    if (type.kind === TypeReferenceKind.array) {
      const singular = this.modelNamingService.singularise(wireName, scope.casing);
      const hasSuffix = type.items.kind === TypeReferenceKind.object && type.items.hasArraySuffix;
      const itemName = hasSuffix ? `${singular}${arraySuffixWord}` : singular;
      return { ...type, items: this.nameNestedType(type.items, itemName, scope, takenNames) };
    }
    if (type.kind === TypeReferenceKind.union) {
      return {
        ...type,
        variants: type.variants.map((variant) => ({
          ...variant,
          type: this.nameVariantType(variant, scope, takenNames),
        })),
      };
    }
    return this.nameNestedObject(
      type,
      { name: this.modelNamingService.toPascalCase(wireName, scope.casing), isVariant: false },
      scope,
      takenNames,
    );
  }

  /**
   * Names the inline object a union variant is, or the objects it holds, under the variant's own name
   * (F7: `Parent.Card`, as OpenAI's `Custom.Text`).
   */
  private nameVariantType(
    variant: IUnionVariantModel,
    scope: INestedNamingScope,
    takenNames: string[],
  ): TypeReference {
    if (variant.type.kind === TypeReferenceKind.object) {
      return this.nameNestedObject(
        variant.type,
        { name: variant.name, isVariant: true },
        scope,
        takenNames,
      );
    }
    return this.nameNestedType(variant.type, variant.name, scope, takenNames);
  }

  /**
   * Gives an inline object the name, or the next free `<name><n>`, and names the objects nested in
   * its properties under it. A map and a name that cannot start a type stay unnamed.
   */
  private nameNestedObject(
    type: TypeReference,
    { name, isVariant }: INestedNameSource,
    scope: INestedNamingScope,
    takenNames: string[],
  ): TypeReference {
    const isMap =
      type.kind === TypeReferenceKind.object && type.properties.length === 0 && !type.isEmptyObject;
    if (type.kind !== TypeReferenceKind.object || isMap || !typeStartPattern.test(name)) {
      return type;
    }
    const clash = this.describeNameClash(name, scope, takenNames);
    const uniqueName = this.findFreeNestedName(name, scope, takenNames);
    if (clash !== null) {
      scope.reportCollision({
        parentNames: scope.parentNames,
        name,
        fallback: uniqueName,
        clash,
        isVariant,
      });
    }
    takenNames.push(uniqueName);
    return {
      ...type,
      nestedName: { parentNames: scope.parentNames, name: uniqueName },
      properties: this.nameNestedProperties(type.properties, {
        ...scope,
        parentNames: [...scope.parentNames, uniqueName],
      }),
    };
  }

  /**
   * Names the inline objects nested in the properties of a named type.
   *
   * @param properties - the type's properties.
   * @param scope - the names down to the type itself, the casing and the collision reporter.
   * @returns the properties, each with its nested objects named, siblings never alike.
   */
  nameNestedProperties(
    properties: readonly IPropertyModel[],
    scope: INestedNamingScope,
  ): IPropertyModel[] {
    const takenNames: string[] = [];
    return properties.map((property) => ({
      ...property,
      type: this.nameNestedType(property.type, property.wireName, scope, takenNames),
    }));
  }

  /** The name itself when no sibling or ancestor has it, else the first free `<name><n>`. */
  private findFreeNestedName(
    name: string,
    scope: INestedNamingScope,
    takenNames: readonly string[],
  ): string {
    let candidate = name;
    for (
      let suffix = firstFallbackSuffix;
      this.describeNameClash(candidate, scope, takenNames) !== null;
      suffix += 1
    ) {
      candidate = `${name}${String(suffix)}`;
    }
    return candidate;
  }

  /**
   * Says what a nested name clashes with: a sibling, an ancestor, or a type name a writer reserves
   * for members, named; `null` for none.
   */
  private describeNameClash(
    name: string,
    { parentNames, reservedTypeNames }: INestedNamingScope,
    takenNames: readonly string[],
  ): string | null {
    if (takenNames.includes(name)) {
      return 'a sibling';
    }
    if (parentNames.includes(name)) {
      return 'an ancestor';
    }
    return reservedTypeNames.includes(name)
      ? `${name}, a type name a target writer reserves`
      : null;
  }
}
