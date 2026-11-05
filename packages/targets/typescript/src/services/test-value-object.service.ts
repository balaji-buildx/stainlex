import {
  type IModelDefinition,
  type IModelTypeReference,
  type IPropertyModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import type { IUnionPart } from '../interfaces/i-union-part.js';

/**
 * Fills the objects and declared models of a test value: the entries of a type's properties, of
 * the models it composes and of the parts no object can merge (F35).
 *
 * @remarks
 * This is the object half of `TestValueService`. The two recurse into each other (an object's
 * property is any type, and a union's variant is an object), so this service calls back into
 * `scope.renderer.deriveValue` for every property, and `TestValueService` calls `deriveObject`,
 * `deriveModel` and `collectComposedEntries` for the object-shaped types. Rules about what an
 * object's entries are (which properties, which key wins, how many fields) belong here; rules about
 * which value a scalar, list or union takes belong in `TestValueService` and
 * `TestValueVariantService`.
 *
 * It does not depend on `TestValueService`: the writer that gives each property its value rides in
 * the `ITestValueScope` passed to every call, as `ITypeRenderer` does for `LiteralTypeService`.
 * Entries are keyed by wire name, which the writer cases as property keys (T8a).
 */
export class TestValueObjectService {
  /**
   * @param parts - the services that case keys, derive scalar values, name models, decide a
   *   composition of scalars, choose a union's variant and record what no value satisfies.
   */
  constructor(private readonly parts: ITestValueParts) {}

  /**
   * Collects the entries a params object sends for the declared models its body composes: each
   * model's required fields, or every field when the test fills optional ones too.
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param scope - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one entry per field, in composition order.
   */
  collectComposedEntries(
    composedModels: readonly IModelTypeReference[],
    scope: ITestValueScope,
  ): ITestValueEntry[] {
    return [...this.collectModelEntries(composedModels, scope, []).values()];
  }

  /**
   * Derives an object of the properties that are required, or all of them, the values of the models
   * it composes, and the discriminator property when one is set. A composition that adds no entry
   * and whose parts are scalars takes the value of the type it is, the intersection of those
   * scalars: the one value `ComposedTypeService.resolveScalarComposition` proves.
   */
  deriveObject(
    source: IComposedTypeSource,
    name: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): TestValue {
    const part = this.parts.objectVariantService.findObjectUnion(source);
    if (part !== null) {
      return (
        this.deriveVariantObject(part, name, scope, discriminator) ?? {
          kind: TestValueKind.object,
          entries: [],
        }
      );
    }
    const entries = [...this.collectEntries(source, name, scope, discriminator).values()];
    return this.resolveComposedValue(source, entries, name, scope);
  }

  /**
   * Gives an object's entries as its value, or, for a composition that adds no entry and whose parts
   * are scalars, the value of the one scalar `ComposedTypeService.resolveScalarComposition` proves.
   */
  private resolveComposedValue(
    source: IComposedTypeSource,
    entries: ITestValueEntry[],
    name: string,
    scope: ITestValueScope,
  ): TestValue {
    const object: TestValue = { kind: TestValueKind.object, entries };
    const isPlainObject = source.unmergedTypes.length === 0 && source.composedModels.length === 0;
    if (entries.length > 0 && isPlainObject) {
      return object;
    }
    const scalar = this.parts.composedTypeService.resolveScalarComposition(source, scope.typeScope);
    if (scalar === null) {
      return object;
    }
    if (scalar.valueType === null) {
      return this.parts.testValueFindingService.recordScalarRefusal(scalar.refusal, scope);
    }
    return scope.renderer.deriveValue(scalar.valueType, name, scope) ?? object;
  }

  /**
   * Derives a declared model, or its params model in a request scope: an object of its properties,
   * or the value of the enum, constant, primitive or array it is a type alias of
   * (`deriveDefinition`). A model already being filled further out
   * cannot be written again, so it is `null` (the value) when the reference allows that, else left
   * out.
   *
   * @param reference - the reference to the model: its name, and whether it allows `null`.
   * @param valueName - the property or parameter the value is for, which a string takes as its text.
   * @param discriminator - the discriminator property to set on the model's object, or `null`.
   */
  deriveModel(
    reference: IModelTypeReference,
    valueName: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): TestValue | null {
    const name = this.parts.typePositionService.resolveModelName(reference.name, scope.typeScope);
    if (scope.modelsInProgress.includes(name)) {
      return reference.isNullable ? { kind: TestValueKind.scalar, value: null } : null;
    }
    const definition: IModelDefinition | undefined = scope.typeScope.definitions.get(name);
    const authored = {
      ...scope,
      typeScope: this.parts.typePositionService.changePosition(
        scope.typeScope,
        TypePosition.response,
      ),
    };
    const aliasOf = definition?.aliasOf ?? null;
    if (aliasOf !== null) {
      return this.deriveModel({ ...reference, name: aliasOf }, valueName, authored, discriminator);
    }
    if (definition === undefined) {
      return { kind: TestValueKind.object, entries: [] };
    }
    const insideModel = {
      ...authored,
      modelsInProgress: [...scope.modelsInProgress, name],
      findings: this.locateFindings(scope.findings, definition),
    };
    return this.deriveDefinition(definition, valueName, insideModel, discriminator);
  }

  /**
   * Derives a declared model being filled: its object, the value of the type it aliases, or, for an
   * alias of a model that requires names of it (`objectConstraints.composedRequired`, D2 N1), that
   * model with those names required.
   */
  private deriveDefinition(
    definition: IModelDefinition,
    valueName: string,
    insideModel: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): TestValue | null {
    const { nonObjectType } = definition;
    if (nonObjectType?.kind === TypeReferenceKind.model && definition.objectConstraints !== null) {
      const composing = { ...definition, composedModels: [nonObjectType] };
      return this.deriveObject(composing, valueName, insideModel, discriminator);
    }
    return nonObjectType === null
      ? this.deriveObject(definition, valueName, insideModel, discriminator)
      : insideModel.renderer.deriveValue(nonObjectType, valueName, insideModel);
  }

  /**
   * Moves the findings' subject and spec pointer to a declared model being filled, so a refusal
   * inside it names the model.
   */
  private locateFindings(
    findings: ITestValueFindings | null,
    definition: IModelDefinition,
  ): ITestValueFindings | null {
    return findings === null
      ? null
      : {
          ...findings,
          subject: `model ${definition.name}`,
          specPointer: definition.specPointer ?? findings.specPointer,
        };
  }

  /**
   * Collects an object's entries by wire name: the composed models' first, then the entries of a
   * part no object can merge whose value is an object, then the object's own properties that
   * `FieldSelectionService` selects. An own property replaces an earlier entry of the same key in
   * its place, even when it is optional (T7), so no key is written twice. A union of objects among
   * the parts is merged in as one variant first (`deriveVariantObject`), whose ambiguity mark, if
   * any, is not kept in entries.
   *
   * @remarks
   * A selection the object's keywords refuse (a required name no property declares, too few
   * properties) is recorded as a `testValue` finding, which makes a union take its next variant
   * (T2).
   */
  private collectEntries(
    source: IComposedTypeSource,
    name: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): Map<string, ITestValueEntry> {
    const part = this.parts.objectVariantService.findObjectUnion(source);
    if (part !== null) {
      const chosen = this.deriveVariantObject(part, name, scope, discriminator);
      const object = chosen?.kind === TestValueKind.ambiguous ? chosen.value : chosen;
      const entries = object?.kind === TestValueKind.object ? object.entries : [];
      return new Map(entries.map((entry) => [entry.wireName, entry]));
    }
    const entries = this.collectPartEntries(source, scope);
    const presetNames = source.properties
      .map(({ wireName }) => wireName)
      .filter((wireName) => entries.has(wireName));
    const selection = this.parts.fieldSelectionService.selectFields(
      source.properties,
      source.objectConstraints,
      scope.includesOptional,
      discriminator === null ? presetNames : [discriminator.propertyName, ...presetNames],
    );
    if (selection.refusal !== null) {
      this.parts.testValueFindingService.recordValueRefusal(name, selection.refusal, scope);
    }
    this.applyOwnEntries(entries, selection.fields, scope, discriminator);
    return entries;
  }

  /**
   * Collects the entries of an object's composed models, with the names `composedRequired` lists
   * required of them, and the entries of each part no object can merge whose value is an object,
   * merged in by key as a spread would be (T8a).
   */
  private collectPartEntries(
    source: IComposedTypeSource,
    scope: ITestValueScope,
  ): Map<string, ITestValueEntry> {
    const entries = this.collectModelEntries(
      source.composedModels,
      scope,
      source.objectConstraints?.composedRequired ?? [],
    );
    for (const type of source.unmergedTypes) {
      const value = scope.renderer.deriveValue(type, 'unmerged', scope);
      if (value?.kind === TestValueKind.object) {
        value.entries.forEach((entry) => entries.set(entry.wireName, entry));
      }
    }
    return entries;
  }

  /**
   * Derives an object one of whose parts is a union of objects, with the union replaced by one object
   * variant (`ObjectVariantService.mergeVariant`), chosen as a union's variant is
   * (`TestValueVariantService.chooseValue`): for a `oneOf`, a value that matches that variant alone
   * and still satisfies the object (T8b). A discriminated union sets the variant's discriminator
   * value, unless the object already sets one.
   */
  private deriveVariantObject(
    part: IUnionPart,
    name: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): TestValue | null {
    const { objectVariantService, testValueVariantService } = this.parts;
    const options = part.union.variants.flatMap((variant, variantIndex) => {
      if (variant.type.kind !== TypeReferenceKind.object) {
        return [];
      }
      const source = objectVariantService.mergeVariant(part.source, part.unionIndex, variant.type);
      const variantDiscriminator =
        discriminator ??
        testValueVariantService.toDiscriminator(part.union, variant.discriminatorValue);
      return [
        {
          variantIndex,
          derive: (optionScope: ITestValueScope): TestValue | null =>
            this.deriveObject(source, name, optionScope, variantDiscriminator),
        },
      ];
    });
    return testValueVariantService.chooseValue(
      { union: part.union, options, holder: part.source },
      name,
      scope,
    );
  }

  /**
   * Sets the entries of the selected own properties, by wire name: the discriminator's value for
   * the discriminator property, else the property's own. The discriminator's value also replaces a
   * composed model's entry of its key, so a model variant an object composes keeps its variant's
   * value (I4).
   */
  private applyOwnEntries(
    entries: Map<string, ITestValueEntry>,
    properties: readonly IPropertyModel[],
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): void {
    const discriminatorEntry = this.toDiscriminatorEntry(discriminator);
    for (const property of properties) {
      const { wireName } = property;
      const value =
        wireName === discriminatorEntry?.wireName
          ? discriminatorEntry.value
          : this.derivePropertyValue(property, scope);
      if (value !== null) {
        const isOptional = scope.includesOptional && !property.isRequired;
        entries.set(wireName, { wireName, value, isOptional });
      }
    }
    if (discriminatorEntry !== null && entries.has(discriminatorEntry.wireName)) {
      entries.set(discriminatorEntry.wireName, discriminatorEntry);
    }
  }

  /** Builds the entry a discriminator setting writes, or `null` when none is set. */
  private toDiscriminatorEntry(
    discriminator: IDiscriminatorSetting | null,
  ): ITestValueEntry | null {
    return discriminator === null
      ? null
      : {
          wireName: discriminator.propertyName,
          value: { kind: TestValueKind.scalar, value: discriminator.value },
          isOptional: false,
        };
  }

  /**
   * Derives one property's value, recording a required one that has none
   * (`TestValueFindingService.recordUnfilledRequired`).
   */
  private derivePropertyValue(property: IPropertyModel, scope: ITestValueScope): TestValue | null {
    const shapeCount = scope.findings?.shapes.length ?? 0;
    const value = scope.renderer.deriveValue(property.type, property.wireName, scope);
    return this.parts.testValueFindingService.recordUnfilledRequired(
      property,
      value,
      shapeCount,
      scope,
    );
  }

  /**
   * Collects the entries of composed declared models, flattened. A model already being filled
   * further out, one that is not found and one that is not an object add none. The names in
   * `requiredNames` (`IObjectConstraintsModel.composedRequired`) are filled as required fields of
   * each model, for this use only (I4).
   */
  private collectModelEntries(
    composedModels: readonly IModelTypeReference[],
    scope: ITestValueScope,
    requiredNames: readonly string[],
  ): Map<string, ITestValueEntry> {
    const entries = new Map<string, ITestValueEntry>();
    const authoredScope = this.parts.typePositionService.changePosition(
      scope.typeScope,
      TypePosition.response,
    );
    for (const { name } of this.parts.typePositionService.resolveComposedModels(
      composedModels,
      scope.typeScope,
    )) {
      const definition = scope.typeScope.definitions.get(name);
      if (definition !== undefined && !scope.modelsInProgress.includes(name)) {
        const insideModel = {
          ...scope,
          typeScope: authoredScope,
          modelsInProgress: [...scope.modelsInProgress, name],
          findings: this.locateFindings(scope.findings, definition),
        };
        const required = {
          ...definition,
          properties: definition.properties.map((property) =>
            requiredNames.includes(property.wireName)
              ? { ...property, isRequired: true }
              : property,
          ),
        };
        const own =
          definition.aliasOf === null
            ? this.collectEntries(required, definition.name, insideModel, null)
            : this.collectModelEntries(
                [
                  {
                    kind: TypeReferenceKind.model,
                    name: definition.aliasOf,
                    isNullable: false,
                    isEmptyObject: false,
                  },
                ],
                insideModel,
                requiredNames,
              );
        own.forEach((entry, key) => entries.set(key, entry));
      }
    }
    return entries;
  }
}
