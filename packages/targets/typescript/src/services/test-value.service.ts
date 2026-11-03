import {
  type IClientOptionModel,
  type IEnumTypeReference,
  type IModelDefinition,
  type IModelTypeReference,
  type ISdkModel,
  type IUnionTypeReference,
  type IUnionVariantModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IDiscriminatorSetting } from '../interfaces/i-discriminator-setting.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { LiteralTypeService } from './literal-type.service.js';
import type { TypePositionService } from './type-position.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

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
   * @param typeScriptNamingService - cases the property keys and the option labels.
   * @param literalTypeService - writes an enum member's or a constant's literal.
   * @param typePositionService - names the model a reference is filled from.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly literalTypeService: LiteralTypeService,
    private readonly typePositionService: TypePositionService,
  ) {}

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
        return this.renderPrimitive(type.primitive, name);
      case TypeReferenceKind.array:
        return this.renderArrayValue(type.items, name, context);
      case TypeReferenceKind.object:
        return this.renderObject(type, name, context, null);
      case TypeReferenceKind.model:
        return this.renderModel(type, name, context, null);
      case TypeReferenceKind.enum:
        return this.renderEnumValue(type);
      case TypeReferenceKind.constant:
        return this.literalTypeService.renderConstant(type);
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
      ? `'My ${this.typeScriptNamingService.toTitleWords(option.name, model.casing)}'`
      : this.renderPrimitive(option.type, option.name);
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
    const ownKeys = ownWireNames.map((name) => this.typeScriptNamingService.toPropertyKey(name));
    return [...this.collectModelEntries(composedModels, context)]
      .filter(([key]) => !ownKeys.includes(key))
      .map(([, entry]) => entry);
  }

  /**
   * Writes an enum's first member, which is never `null`, as its literal.
   *
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never
   *   builds; a property is never silently left out.
   */
  private renderEnumValue(type: IEnumTypeReference): string {
    const [firstMember] = type.members;
    if (firstMember === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `an enum of ${type.primitive}`,
        'it has no member to use as a test value',
      );
    }
    return this.literalTypeService.renderLiteral(firstMember.value);
  }

  /**
   * Writes a list of one element, or an empty list when the element cannot hold a finite value.
   */
  private renderArrayValue(items: TypeReference, name: string, context: ITestValueContext): string {
    const item = this.renderValue(items, name, context);
    return item === null ? '[]' : `[${item}]`;
  }

  /**
   * Writes a primitive's value. A string is its own name, so two fields never share a value.
   */
  private renderPrimitive(primitive: PrimitiveKind, name: string): string {
    switch (primitive) {
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return '0';
      case PrimitiveKind.boolean:
        return 'true';
      case PrimitiveKind.string:
      case PrimitiveKind.unknown:
        return this.literalTypeService.renderLiteral(name);
    }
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
   * scalars, so it takes the value of the part that narrows the rest.
   */
  private renderObject(
    source: IComposedTypeSource,
    name: string,
    context: ITestValueContext,
    discriminator: IDiscriminatorSetting | null,
  ): string {
    const entries = [...this.collectEntries(source, context, discriminator).values()];
    if (entries.length > 0) {
      return `{ ${entries.join(', ')} }`;
    }
    const scalarPart = this.findScalarPart(source, context);
    return scalarPart === null ? '{}' : (this.renderValue(scalarPart, name, context) ?? '{}');
  }

  /**
   * Finds the part of a composition of scalars that a value for the whole must come from: the first
   * enum or constant, which is a subtype of the string or number beside it, else the first scalar.
   *
   * @returns the part, or `null` when the composition has no scalar part.
   */
  private findScalarPart(
    source: IComposedTypeSource,
    context: ITestValueContext,
  ): TypeReference | null {
    const modelScope = this.typePositionService.changePosition(
      context.typeScope,
      TypePosition.response,
    );
    const parts = [
      ...source.unmergedTypes.filter((type) => this.isScalarType(type)),
      ...this.typePositionService
        .resolveComposedModels(source.composedModels, context.typeScope)
        .flatMap(({ name }) => this.listModelScalarParts(name, modelScope, new Set())),
    ];
    return parts.find((type) => type.kind !== TypeReferenceKind.primitive) ?? parts[0] ?? null;
  }

  /**
   * Lists the scalar parts of a declared model, through the models it aliases and composes; a model
   * met twice, or on a cycle, counts once.
   */
  private listModelScalarParts(
    name: string,
    modelScope: ITypeScope,
    visited: Set<string>,
  ): TypeReference[] {
    const definition = modelScope.definitions.get(name);
    if (definition === undefined || visited.has(name)) {
      return [];
    }
    visited.add(name);
    if (definition.aliasOf !== null) {
      return this.listModelScalarParts(definition.aliasOf, modelScope, visited);
    }
    const { nonObjectType } = definition;
    if (nonObjectType !== null) {
      return this.isScalarType(nonObjectType) ? [nonObjectType] : [];
    }
    return [
      ...definition.unmergedTypes.filter((type) => this.isScalarType(type)),
      ...this.typePositionService
        .resolveComposedModels(definition.composedModels, modelScope)
        .flatMap((composed) => this.listModelScalarParts(composed.name, modelScope, visited)),
    ];
  }

  /**
   * Whether a type is a primitive, an enum or a constant: a value of one is a value of the whole
   * when the type is intersected with a supertype of it.
   */
  private isScalarType(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.primitive ||
      type.kind === TypeReferenceKind.enum ||
      type.kind === TypeReferenceKind.constant
    );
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
          ? this.literalTypeService.renderLiteral(discriminator.value)
          : this.renderValue(property.type, property.wireName, context);
        const key = this.typeScriptNamingService.toPropertyKey(property.wireName);
        if (value !== null) {
          entries.set(key, `${key}: ${value}`);
        }
      }
    }
    return entries;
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
    const authoredScope = this.typePositionService.changePosition(
      context.typeScope,
      TypePosition.response,
    );
    for (const { name } of this.typePositionService.resolveComposedModels(
      composedModels,
      context.typeScope,
    )) {
      const definition = context.typeScope.definitions.get(name);
      if (definition !== undefined && !context.modelsInProgress.includes(name)) {
        const insideModel = {
          ...context,
          typeScope: authoredScope,
          modelsInProgress: [...context.modelsInProgress, name],
        };
        const own =
          definition.aliasOf === null
            ? this.collectEntries(definition, insideModel, null)
            : this.collectModelEntries(
                [{ kind: TypeReferenceKind.model, name: definition.aliasOf, isNullable: false }],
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
    const name = this.typePositionService.resolveModelName(reference.name, context.typeScope);
    if (context.modelsInProgress.includes(name)) {
      return reference.isNullable ? 'null' : null;
    }
    const definition: IModelDefinition | undefined = context.typeScope.definitions.get(name);
    const authored = {
      ...context,
      typeScope: this.typePositionService.changePosition(context.typeScope, TypePosition.response),
    };
    const aliasOf = definition?.aliasOf ?? null;
    if (aliasOf !== null) {
      return this.renderModel({ ...reference, name: aliasOf }, valueName, authored, discriminator);
    }
    if (definition === undefined) {
      return '{}';
    }
    const insideModel = { ...authored, modelsInProgress: [...context.modelsInProgress, name] };
    return definition.nonObjectType === null
      ? this.renderObject(definition, valueName, insideModel, discriminator)
      : this.renderValue(definition.nonObjectType, valueName, insideModel);
  }
}
