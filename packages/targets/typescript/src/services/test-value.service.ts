import {
  type IClientOptionModel,
  type IEnumTypeReference,
  type IModelDefinition,
  type IPropertyModel,
  type ISdkModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { LiteralTypeService } from './literal-type.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Derives the values the generated endpoint tests send, from the type alone (F35).
 *
 * @remarks
 * The SDK model carries types, not the spec's examples: a string is its own parameter name, a
 * number is `0`, a boolean is `true`, an enum is its first member (D41), a constant is its own
 * value, an array holds one item, and a model or object is filled from its properties. The same
 * type always yields the same text (P3). A model that contains itself is cut at its second
 * appearance, because a finite value cannot hold it.
 */
export class TestValueService {
  /**
   * @param typeScriptNamingService - cases the property keys and the option labels.
   * @param literalTypeService - writes an enum member's or a constant's literal.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly literalTypeService: LiteralTypeService,
  ) {}

  /**
   * Derives a value for a type.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value, in which
   *   case the property is left out.
   * @throws UnwritableSdkModelException for a union, whose type the finder lists first.
   */
  renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null {
    switch (type.kind) {
      case TypeReferenceKind.primitive:
        return this.renderPrimitive(type.primitive, name);
      case TypeReferenceKind.array:
        return this.renderArrayValue(type.items, name, context);
      case TypeReferenceKind.object:
        return this.renderObject(type.properties, context);
      case TypeReferenceKind.model:
        return this.renderModel(type.name, type.isNullable, name, context);
      case TypeReferenceKind.enum:
        return this.renderEnumValue(type);
      case TypeReferenceKind.constant:
        return this.literalTypeService.renderConstant(type);
      case TypeReferenceKind.union:
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `a test value for ${name}`,
          'union types are written from F21 (M1b)',
        );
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
   * Writes an object literal of the properties that are required, or all of them.
   */
  private renderObject(properties: readonly IPropertyModel[], context: ITestValueContext): string {
    const entries = properties
      .filter((property) => context.includesOptional || property.isRequired)
      .flatMap((property) => {
        const value = this.renderValue(property.type, property.wireName, context);
        return value === null
          ? []
          : [`${this.typeScriptNamingService.toPropertyKey(property.wireName)}: ${value}`];
      });
    return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
  }

  /**
   * Writes a declared model: an object literal of its properties, or the value of the enum, constant,
   * primitive or array it is a type alias of. A model already being filled further out cannot be
   * written again, so it is `null` (the value) when the reference allows that, else left out.
   *
   * @param name - the model's name.
   * @param isNullable - whether the reference allows `null`.
   * @param valueName - the property or parameter the value is for, which a string takes as its text.
   */
  private renderModel(
    name: string,
    isNullable: boolean,
    valueName: string,
    context: ITestValueContext,
  ): string | null {
    if (context.modelsInProgress.includes(name)) {
      return isNullable ? 'null' : null;
    }
    const definition: IModelDefinition | undefined = context.model.models.find(
      (candidate) => candidate.name === name,
    );
    const aliasOf = definition?.aliasOf ?? null;
    if (aliasOf !== null) {
      return this.renderModel(aliasOf, isNullable, valueName, context);
    }
    if (definition === undefined) {
      return '{}';
    }
    const insideModel = { ...context, modelsInProgress: [...context.modelsInProgress, name] };
    return definition.nonObjectType === null
      ? this.renderObject(definition.properties, insideModel)
      : this.renderValue(definition.nonObjectType, valueName, insideModel);
  }
}
