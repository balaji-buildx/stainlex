import {
  type IModelDefinition,
  type IModelTypeReference,
  type IPropertyModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueFindings } from '../interfaces/i-test-value-findings.js';
import type { ITestValueParts } from '../interfaces/i-test-value-parts.js';
import type { ITestValueRenderer } from '../interfaces/i-test-value-renderer.js';

/**
 * Fills the objects and declared models of a test value: the entries of a type's properties, of
 * the models it composes and of the parts no object can merge (F35).
 *
 * @remarks
 * This is the object half of `TestValueService`. The two recurse into each other (an object's
 * property is any type, and a union's variant is an object), so this service calls back into
 * `ITestValueRenderer.renderValue` for every property, and `TestValueService` calls `renderObject`,
 * `renderModel` and `renderComposedEntries` for the object-shaped types. Rules about what an
 * object's entries are (which properties, which key wins, how many fields) belong here; rules about
 * which value a scalar, list or union takes belong in `TestValueService`.
 */
export class TestValueObjectService {
  /**
   * @param parts - the services that case keys, derive scalar values, name models, decide a
   *   composition of scalars and record what no value satisfies.
   * @param renderer - gives a value to a property's type: `TestValueService`, which owns this
   *   service.
   */
  constructor(
    private readonly parts: ITestValueParts,
    private readonly renderer: ITestValueRenderer,
  ) {}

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
   * Writes an object literal of the properties that are required, or all of them, the values of
   * the models it composes, and the discriminator property when one is set. A composition that adds
   * no entry and whose parts are scalars is written as the type is, the intersection of those
   * scalars, so it takes the one value `ComposedTypeService.resolveScalarComposition` proves.
   */
  renderObject(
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
    return this.renderer.renderValue(scalar.valueType, name, context) ?? '{}';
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
      const value = this.renderer.renderValue(type, 'unmerged', context);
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
    const value = this.renderer.renderValue(property.type, property.wireName, context);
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
  collectModelEntries(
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
  renderModel(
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
      : this.renderer.renderValue(definition.nonObjectType, valueName, insideModel);
  }
}
