import {
  type IModelDefinition,
  type IModelTypeReference,
  type IPropertyModel,
  type IUnionTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableShapeKind } from '@stainlex/writer-kit';

import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueScope } from '../interfaces/i-test-value-scope.js';
import type { IUnionPart } from '../interfaces/i-union-part.js';
import type { IVariantCandidate } from '../interfaces/i-variant-candidate.js';

/**
 * Fills the objects and declared models of a test value: the entries of a type's properties, of
 * the models it composes and of the parts no object can merge (F35).
 *
 * @remarks
 * This is the object half of `TestValueService`. The two recurse into each other (an object's
 * property is any type, and a union's variant is an object), so this service calls back into
 * `scope.renderer.renderValue` for every property, and `TestValueService` calls `renderObject`,
 * `renderModel` and `renderComposedEntries` for the object-shaped types. Rules about what an
 * object's entries are (which properties, which key wins, how many fields) belong here; rules about
 * which value a scalar, list or union takes belong in `TestValueService`.
 *
 * It does not depend on `TestValueService`: the writer that gives each property its value rides in
 * the `ITestValueScope` passed to every call, as `ITypeRenderer` does for `LiteralTypeService`.
 */
export class TestValueObjectService {
  /**
   * @param parts - the services that case keys, derive scalar values, name models, decide a
   *   composition of scalars and record what no value satisfies.
   */
  constructor(private readonly parts: ITestValueParts) {}

  /**
   * Writes the entries a params object sends for the declared models its body composes: each
   * model's required fields, or every field when the test fills optional ones too.
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param ownWireNames - the params object's own fields, which a composed model's field of the
   *   same name yields to, so no key is written twice.
   * @param scope - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one `key: value` entry per field, in composition order.
   */
  renderComposedEntries(
    composedModels: readonly IModelTypeReference[],
    ownWireNames: readonly string[],
    scope: ITestValueScope,
  ): string[] {
    const ownKeys = ownWireNames.map((name) =>
      this.parts.typeScriptNamingService.toPropertyKey(name),
    );
    return [...this.collectModelEntries(composedModels, scope, [])]
      .filter(([key]) => !ownKeys.includes(key))
      .map(([, entry]) => entry);
  }

  /**
   * Writes an object literal of the properties that are required, or all of them, the values of
   * the models it composes, and the discriminator property when one is set. A composition that adds
   * no entry and whose parts are scalars is written as the type is, the intersection of those
   * scalars, so it takes the one value `ComposedTypeService.resolveScalarComposition` proves.
   */
  renderObject(
    source: IComposedTypeSource,
    name: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): string {
    const entries = [...this.collectEntries(source, name, scope, discriminator).values()];
    const isPlainObject = source.unmergedTypes.length === 0 && source.composedModels.length === 0;
    if (entries.length > 0 && isPlainObject) {
      return `{ ${entries.join(', ')} }`;
    }
    const scalar = this.parts.composedTypeService.resolveScalarComposition(source, scope.typeScope);
    if (scalar === null) {
      return entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}';
    }
    if (scalar.valueType === null) {
      return this.parts.testValueFindingService.recordScalarRefusal(scalar.refusal, scope);
    }
    return scope.renderer.renderValue(scalar.valueType, name, scope) ?? '{}';
  }

  /**
   * Writes a declared model, or its params model in a request scope: an object literal of its
   * properties, or the value of the enum, constant, primitive or array it is a type alias of
   * (`renderDefinition`). A model already being filled further out
   * cannot be written again, so it is `null` (the value) when the reference allows that, else left
   * out.
   *
   * @param reference - the reference to the model: its name, and whether it allows `null`.
   * @param valueName - the property or parameter the value is for, which a string takes as its text.
   * @param discriminator - the discriminator property to set on the model's object, or `null`.
   */
  renderModel(
    reference: IModelTypeReference,
    valueName: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): string | null {
    const name = this.parts.typePositionService.resolveModelName(reference.name, scope.typeScope);
    if (scope.modelsInProgress.includes(name)) {
      return reference.isNullable ? 'null' : null;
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
      return this.renderModel({ ...reference, name: aliasOf }, valueName, authored, discriminator);
    }
    if (definition === undefined) {
      return '{}';
    }
    const insideModel = {
      ...authored,
      modelsInProgress: [...scope.modelsInProgress, name],
      findings: this.locateFindings(scope.findings, definition),
    };
    return this.renderDefinition(definition, valueName, insideModel, discriminator);
  }

  /**
   * Writes a declared model being filled: its object, the value of the type it aliases, or, for an
   * alias of a model that requires names of it (`objectConstraints.composedRequired`, D2 N1), that
   * model with those names required.
   */
  private renderDefinition(
    definition: IModelDefinition,
    valueName: string,
    insideModel: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): string | null {
    const { nonObjectType } = definition;
    if (nonObjectType?.kind === TypeReferenceKind.model && definition.objectConstraints !== null) {
      const composing = { ...definition, composedModels: [nonObjectType] };
      return this.renderObject(composing, valueName, insideModel, discriminator);
    }
    return nonObjectType === null
      ? this.renderObject(definition, valueName, insideModel, discriminator)
      : insideModel.renderer.renderValue(nonObjectType, valueName, insideModel);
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
   * Collects an object's entries by property key: the composed models' first, then a part no object
   * can merge as the spread of its value, then the object's own properties that
   * `FieldSelectionService` selects. An own property replaces a composed model's entry of the same
   * key, even when it is optional (T7), so no key is written twice. A union of objects among the
   * parts is merged in as one variant first (`collectVariantEntries`).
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
  ): Map<string, string> {
    const unionIndex = source.unmergedTypes.findIndex((type) => this.isObjectUnion(type));
    const union = source.unmergedTypes[unionIndex];
    if (union?.kind === TypeReferenceKind.union) {
      return this.collectVariantEntries({ source, unionIndex, union }, name, scope, discriminator);
    }
    const entries = this.collectPartEntries(source, scope);
    const presetNames = source.properties
      .map(({ wireName }) => wireName)
      .filter((wireName) =>
        entries.has(this.parts.typeScriptNamingService.toPropertyKey(wireName)),
      );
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
   * required of them, and of each part no object can merge as the spread of its value.
   */
  private collectPartEntries(
    source: IComposedTypeSource,
    scope: ITestValueScope,
  ): Map<string, string> {
    const entries = this.collectModelEntries(
      source.composedModels,
      scope,
      source.objectConstraints?.composedRequired ?? [],
    );
    source.unmergedTypes.forEach((type, index) => {
      const value = scope.renderer.renderValue(type, 'unmerged', scope);
      if (value?.startsWith('{') === true) {
        entries.set(`...${String(index)}`, `...${value}`);
      }
    });
    return entries;
  }

  /**
   * Collects the entries of an object one of whose parts is a union of objects, with the union
   * replaced by one object variant (`ObjectVariantService.mergeVariant`): the first whose entries
   * record no `testValue` refusal, probed against a scratch findings collector as
   * `TestValueService` probes a union's variants, else the first. A discriminated union sets the
   * variant's discriminator value, unless the object already sets one.
   */
  private collectVariantEntries(
    part: IUnionPart,
    name: string,
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): Map<string, string> {
    const candidates = part.union.variants.flatMap((variant) =>
      variant.type.kind === TypeReferenceKind.object
        ? [
            {
              source: this.parts.objectVariantService.mergeVariant(
                part.source,
                part.unionIndex,
                variant.type,
              ),
              discriminator:
                discriminator ?? this.toDiscriminator(part.union, variant.discriminatorValue),
            },
          ]
        : [],
    );
    const chosen =
      candidates.find((candidate) => this.isClean(candidate, name, scope)) ?? candidates[0];
    return chosen === undefined
      ? new Map<string, string>()
      : this.collectEntries(chosen.source, name, scope, chosen.discriminator);
  }

  /**
   * Whether an object's entries can be collected with no `testValue` refusal, probed against a
   * scratch findings collector that records nothing real.
   */
  private isClean(candidate: IVariantCandidate, name: string, scope: ITestValueScope): boolean {
    const probe: ITestValueFindings = {
      shapes: [],
      subject: scope.findings?.subject ?? name,
      specPointer: scope.findings?.specPointer ?? null,
    };
    this.collectEntries(
      candidate.source,
      name,
      { ...scope, findings: probe },
      candidate.discriminator,
    );
    return !probe.shapes.some(({ kind }) => kind === UnwritableShapeKind.testValue);
  }

  /** Builds the discriminator setting of a union's variant, or `null` when it has none. */
  private toDiscriminator(
    union: IUnionTypeReference,
    value: string | null,
  ): IDiscriminatorSetting | null {
    const { discriminatorProperty } = union;
    return discriminatorProperty === null || value === null
      ? null
      : { propertyName: discriminatorProperty, value };
  }

  /** Whether a part no object can merge is a union with an object variant, which is merged in. */
  private isObjectUnion(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.union &&
      type.variants.some((variant) => variant.type.kind === TypeReferenceKind.object)
    );
  }

  /**
   * Sets the entries of the selected own properties, by key: the discriminator's value for the
   * discriminator property, else the property's own. The discriminator's value also replaces a
   * composed model's entry of its key, so a model variant an object composes keeps its variant's
   * value (I4).
   */
  private applyOwnEntries(
    entries: Map<string, string>,
    properties: readonly IPropertyModel[],
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): void {
    const discriminatorKey =
      discriminator === null
        ? null
        : this.parts.typeScriptNamingService.toPropertyKey(discriminator.propertyName);
    const discriminatorValue =
      discriminator === null
        ? null
        : this.parts.scalarValueService.renderLiteral(discriminator.value);
    for (const property of properties) {
      const key = this.parts.typeScriptNamingService.toPropertyKey(property.wireName);
      const value =
        key === discriminatorKey ? discriminatorValue : this.renderPropertyValue(property, scope);
      if (value !== null) {
        entries.set(key, `${key}: ${value}`);
      }
    }
    if (discriminatorKey !== null && entries.has(discriminatorKey)) {
      entries.set(discriminatorKey, `${discriminatorKey}: ${String(discriminatorValue)}`);
    }
  }

  /**
   * Writes one property's value, recording a required one that has none
   * (`TestValueFindingService.recordUnfilledRequired`).
   */
  private renderPropertyValue(property: IPropertyModel, scope: ITestValueScope): string | null {
    const shapeCount = scope.findings?.shapes.length ?? 0;
    const value = scope.renderer.renderValue(property.type, property.wireName, scope);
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
  ): Map<string, string> {
    const entries = new Map<string, string>();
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
