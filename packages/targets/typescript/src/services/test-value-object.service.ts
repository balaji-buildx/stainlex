import {
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectConstraintsModel,
  type IParameterModel,
  type IPropertyModel,
  isParameterRequiredInSignature,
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
    return [...this.collectModelEntries(composedModels, scope)]
      .filter(([key]) => !ownKeys.includes(key))
      .map(([, entry]) => entry);
  }

  /**
   * Selects the body fields of a params object a test fills, by the body's object keywords
   * (`FieldSelectionService`), recording a body no selection satisfies.
   *
   * @param fields - the params object's body fields, in spec order.
   * @param constraints - what the body says of its fields as a whole, `IMethodModel.paramsObjectConstraints`.
   * @param scope - whether optional fields are filled, and where a refusal is recorded.
   * @returns the fields to fill, in the order given.
   * @throws UnwritableSdkModelException when no selection satisfies the body and no finding is
   *   being collected.
   */
  selectParamsFields(
    fields: readonly IParameterModel[],
    constraints: IObjectConstraintsModel | null,
    scope: ITestValueScope,
  ): IParameterModel[] {
    const testFields = fields.map((parameter) => ({
      wireName: parameter.wireName,
      isRequired: isParameterRequiredInSignature(parameter),
      isReadOnly: false,
    }));
    const selection = this.parts.fieldSelectionService.selectFields(
      testFields,
      constraints,
      scope.includesOptional,
      [],
    );
    if (selection.refusal !== null) {
      this.parts.testValueFindingService.recordValueRefusal('params', selection.refusal, scope);
    }
    const names = selection.fields.map(({ wireName }) => wireName);
    return fields.filter(({ wireName }) => names.includes(wireName));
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
   * properties, or the value of the enum, constant, primitive or array it is a type alias of. A model already being filled further out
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
    return definition.nonObjectType === null
      ? this.renderObject(definition, valueName, insideModel, discriminator)
      : scope.renderer.renderValue(definition.nonObjectType, valueName, insideModel);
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
    const entries = this.collectModelEntries(source.composedModels, scope);
    source.unmergedTypes.forEach((type, index) => {
      const value = scope.renderer.renderValue(type, 'unmerged', scope);
      if (value?.startsWith('{') === true) {
        entries.set(`...${String(index)}`, `...${value}`);
      }
    });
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
    this.collectOwnEntries(selection.fields, scope, discriminator).forEach((entry, key) =>
      entries.set(key, entry),
    );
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
   * Writes the entries of the selected own properties, by key: the discriminator's value for the
   * discriminator property, else the property's own.
   */
  private collectOwnEntries(
    properties: readonly IPropertyModel[],
    scope: ITestValueScope,
    discriminator: IDiscriminatorSetting | null,
  ): Map<string, string> {
    const entries = new Map<string, string>();
    for (const property of properties) {
      const value =
        property.wireName === discriminator?.propertyName
          ? this.parts.scalarValueService.renderLiteral(discriminator.value)
          : this.renderPropertyValue(property, scope);
      const key = this.parts.typeScriptNamingService.toPropertyKey(property.wireName);
      if (value !== null) {
        entries.set(key, `${key}: ${value}`);
      }
    }
    return entries;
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
   * further out, one that is not found and one that is not an object add none.
   */
  private collectModelEntries(
    composedModels: readonly IModelTypeReference[],
    scope: ITestValueScope,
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
        const own =
          definition.aliasOf === null
            ? this.collectEntries(definition, definition.name, insideModel, null)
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
              );
        own.forEach((entry, key) => entries.set(key, entry));
      }
    }
    return entries;
  }
}
