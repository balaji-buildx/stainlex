import {
  type IArrayTypeReference,
  type IClientOptionModel,
  type IModelDefinition,
  type IModelTypeReference,
  type IPrimitiveTypeReference,
  type IPropertyModel,
  type ISdkModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';

/**
 * Derives the values the generated endpoint tests send, from the type alone (F35).
 *
 * @remarks
 * The SDK model carries types, not the spec's examples: a string is its own parameter name, a
 * number is `0`, a boolean is `true`, an enum is its first member (D41), a constant is its own
 * value, an array holds one item, a union is its first variant that has a value, and a model or
 * object is filled from its properties and, for a composition, the values of the models it composes
 * and of the first union variant of a part no object can merge. The same
 * type always yields the same text (P3). A model that contains itself is cut at its second
 * appearance, because a finite value cannot hold it.
 *
 * A test sends a request, so a reference to a model with a params model is filled from the params
 * model (F7, F21), and the params model's own fields are filled as its spec authors them.
 */
export class TestValueService {
  /**
   * @param parts - the services that case keys, derive scalar values, name models, decide a
   *   composition of scalars and record what no value satisfies.
   */
  constructor(private readonly parts: ITestValueParts) {}

  /**
   * Derives a value for a type.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value, in which
   *   case the property is left out.
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.renderPrimitiveValue(type, name, context);
      case TypeReferenceKind.array:
        return this.renderArrayValue(type, name, context);
      case TypeReferenceKind.object:
        return this.renderObject(type, name, context, null);
      case TypeReferenceKind.model:
        return this.renderModel(type, name, context, null);
      case TypeReferenceKind.enum:
        return this.parts.scalarValueService.renderEnumValue(type);
      case TypeReferenceKind.constant:
        return this.parts.scalarValueService.renderLiteral(type.value);
      case TypeReferenceKind.union:
        return this.renderUnionValue(type, name, context);
    }
  }

  /**
   * Writes a placeholder for a required client option: `'My API Key'` for a string.
   *
   * @param option - the client option.
   * @param model - the SDK model, whose casing words the label.
   * @returns the value as TypeScript.
   */
  renderOptionValue(option: IClientOptionModel, model: ISdkModel): string {
    return option.type === PrimitiveKind.string || option.type === PrimitiveKind.unknown
      ? `'My ${this.parts.typeScriptNamingService.toTitleWords(option.name, model.casing)}'`
      : this.parts.scalarValueService.renderUnconstrained(option.type, option.name);
  }

  /**
   * Writes the entries a params object sends for the declared models its body composes: each
   * model's required fields, or every field when the test fills optional ones too.
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param ownWireNames - the params object's own fields, which a composed model's field of the
   *   same name yields to, so no key is written twice.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one `key: value` entry per field, in composition order.
   */
  renderComposedEntries(
    composedModels: readonly IModelTypeReference[],
    ownWireNames: readonly string[],
    context: ITestValueContext,
  ): string[] {
    const ownKeys = ownWireNames.map((name) =>
      this.parts.typeScriptNamingService.toPropertyKey(name),
    );
    return [...this.collectModelEntries(composedModels, context)]
      .filter(([key]) => !ownKeys.includes(key))
      .map(([, entry]) => entry);
  }

  /**
   * Writes a list of `max(minItems, 1)` elements, cut to `maxItems`, each the element's value, and
   * `[]` for `maxItems` of `0`.
   *
   * @returns the list, or `null` when the schema asks for elements that no value can be given: a
   *   `minItems` above `maxItems`, or an element with no finite value. Either is recorded as a finding
   *   for the finder (once, when the element already recorded its own).
   * @throws UnwritableSdkModelException when such a list is met and no finding is being collected.
   */
  private renderArrayValue(
    type: IArrayTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const { minItems, maxItems } = type;
    if (minItems !== null && maxItems !== null && minItems > maxItems) {
      return this.parts.testValueFindingService.recordValueRefusal(
        name,
        `a list of at least ${String(minItems)} items and at most ${String(maxItems)}`,
        context,
      );
    }
    const count = Math.min(Math.max(minItems ?? 0, 1), maxItems ?? Infinity);
    return count === 0 ? '[]' : this.renderListItems(type, count, name, context);
  }

  /**
   * Writes a list of `count` copies of the element's value. An element with no finite value gives
   * an empty list when the list may be empty, else a refusal.
   */
  private renderListItems(
    type: IArrayTypeReference,
    count: number,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const shapeCount = context.findings?.shapes.length ?? 0;
    const item = this.renderValue(type.items, name, context);
    if (item !== null) {
      return `[${Array<string>(count).fill(item).join(', ')}]`;
    }
    return this.refuseValuelessItems(type, name, shapeCount, context);
  }

  /**
   * Handles a list whose element has no finite value: an empty list when the list may be empty, else
   * a refusal, recorded here only when the element did not already record its own.
   */
  private refuseValuelessItems(
    type: IArrayTypeReference,
    name: string,
    shapeCount: number,
    context: ITestValueContext,
  ): string | null {
    const minItems = type.minItems ?? 0;
    if (minItems === 0) {
      return '[]';
    }
    const isItemRecorded = (context.findings?.shapes.length ?? 0) > shapeCount;
    return isItemRecorded
      ? null
      : this.parts.testValueFindingService.recordValueRefusal(
          name,
          `a list of at least ${String(minItems)} items whose item has no finite value`,
          context,
        );
  }

  /**
   * Writes a primitive's value (`ScalarValueService`). When no value satisfies the schema it is
   * recorded as a finding and the value is `null`.
   *
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  private renderPrimitiveValue(
    type: IPrimitiveTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const value = this.parts.scalarValueService.renderPrimitive(type, name);
    return (
      value ??
      this.parts.testValueFindingService.recordValueRefusal(
        name,
        this.parts.scalarValueService.describeUnsatisfiable(type),
        context,
      )
    );
  }

  /**
   * Writes the value of a union: the first variant's value that exists, which for a variant of a
   * discriminated union selects that variant.
   *
   * @returns the value, or `null` when no variant can hold a finite value.
   */
  private renderUnionValue(
    union: IUnionTypeReference,
    name: string,
    context: ITestValueContext,
  ): string | null {
    for (const variant of union.variants) {
      const value = this.renderVariantValue(variant, union.discriminatorProperty, name, context);
      if (value !== null) {
        return value;
      }
    }
    return null;
  }

  /**
   * Writes one variant's value, with the discriminator property set to the variant's discriminator
   * value when the union has one and the variant is an object or a model.
   */
  private renderVariantValue(
    variant: IUnionVariantModel,
    discriminatorProperty: string | null,
    name: string,
    context: ITestValueContext,
  ): string | null {
    const { type, discriminatorValue } = variant;
    const discriminator =
      discriminatorProperty === null || discriminatorValue === null
        ? null
        : { propertyName: discriminatorProperty, value: discriminatorValue };
    if (type.kind === TypeReferenceKind.object) {
      return this.renderObject(type, name, context, discriminator);
    }
    if (type.kind === TypeReferenceKind.model) {
      return this.renderModel(type, name, context, discriminator);
    }
    return this.renderValue(type, name, context);
  }

  /**
   * Writes an object literal of the properties that are required, or all of them, the values of
   * the models it composes, and the discriminator property when one is set. A composition that adds
   * no entry and whose parts are scalars is written as the type is, the intersection of those
   * scalars, so it takes the one value `ComposedTypeService.resolveScalarComposition` proves.
   */
  private renderObject(
    source: IComposedTypeSource,
    name: string,
    context: ITestValueContext,
    discriminator: IDiscriminatorSetting | null,
  ): string {
    const entries = [...this.collectEntries(source, context, discriminator).values()];
    const isPlainObject = source.unmergedTypes.length === 0 && source.composedModels.length === 0;
    if (entries.length > 0 && isPlainObject) {
      return `{ ${entries.join(', ')} }`;
    }
    const scalar = this.parts.composedTypeService.resolveScalarComposition(
      source,
      context.typeScope,
    );
    if (scalar === null) {
      return entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}';
    }
    if (scalar.valueType === null) {
      return this.parts.testValueFindingService.recordScalarRefusal(scalar.refusal, context);
    }
    return this.renderValue(scalar.valueType, name, context) ?? '{}';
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
   * can merge as the spread of its value, then the object's own properties, which replace a
   * composed model's entry of the same key, so no key is written twice.
   */
  private collectEntries(
    source: IComposedTypeSource,
    context: ITestValueContext,
    discriminator: IDiscriminatorSetting | null,
  ): Map<string, string> {
    const entries = this.collectModelEntries(source.composedModels, context);
    source.unmergedTypes.forEach((type, index) => {
      const value = this.renderValue(type, 'unmerged', context);
      if (value?.startsWith('{') === true) {
        entries.set(`...${String(index)}`, `...${value}`);
      }
    });
    for (const property of source.properties) {
      const isDiscriminator =
        discriminator !== null && property.wireName === discriminator.propertyName;
      if (context.includesOptional || property.isRequired || isDiscriminator) {
        const value = isDiscriminator
          ? this.parts.scalarValueService.renderLiteral(discriminator.value)
          : this.renderPropertyValue(property, context);
        const key = this.parts.typeScriptNamingService.toPropertyKey(property.wireName);
        if (value !== null) {
          entries.set(key, `${key}: ${value}`);
        }
      }
    }
    return entries;
  }

  /**
   * Writes one property's value, recording a required one that has none
   * (`TestValueFindingService.recordUnfilledRequired`).
   */
  private renderPropertyValue(property: IPropertyModel, context: ITestValueContext): string | null {
    const shapeCount = context.findings?.shapes.length ?? 0;
    const value = this.renderValue(property.type, property.wireName, context);
    return this.parts.testValueFindingService.recordUnfilledRequired(
      property,
      value,
      shapeCount,
      context,
    );
  }

  /**
   * Collects the entries of composed declared models, flattened. A model already being filled
   * further out, one that is not found and one that is not an object add none.
   */
  private collectModelEntries(
    composedModels: readonly IModelTypeReference[],
    context: ITestValueContext,
  ): Map<string, string> {
    const entries = new Map<string, string>();
    const authoredScope = this.parts.typePositionService.changePosition(
      context.typeScope,
      TypePosition.response,
    );
    for (const { name } of this.parts.typePositionService.resolveComposedModels(
      composedModels,
      context.typeScope,
    )) {
      const definition = context.typeScope.definitions.get(name);
      if (definition !== undefined && !context.modelsInProgress.includes(name)) {
        const insideModel = {
          ...context,
          typeScope: authoredScope,
          modelsInProgress: [...context.modelsInProgress, name],
          findings: this.locateFindings(context.findings, definition),
        };
        const own =
          definition.aliasOf === null
            ? this.collectEntries(definition, insideModel, null)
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
  private renderModel(
    reference: IModelTypeReference,
    valueName: string,
    context: ITestValueContext,
    discriminator: IDiscriminatorSetting | null,
  ): string | null {
    const name = this.parts.typePositionService.resolveModelName(reference.name, context.typeScope);
    if (context.modelsInProgress.includes(name)) {
      return reference.isNullable ? 'null' : null;
    }
    const definition: IModelDefinition | undefined = context.typeScope.definitions.get(name);
    const authored = {
      ...context,
      typeScope: this.parts.typePositionService.changePosition(
        context.typeScope,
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
      modelsInProgress: [...context.modelsInProgress, name],
      findings: this.locateFindings(context.findings, definition),
    };
    return definition.nonObjectType === null
      ? this.renderObject(definition, valueName, insideModel, discriminator)
      : this.renderValue(definition.nonObjectType, valueName, insideModel);
  }
}
