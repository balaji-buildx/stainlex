import {
  type IModelDefinition,
  type IParameterModel,
  type IPropertyModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Writes the SDK model's types as TypeScript: type expressions, model interfaces and params
 * interfaces.
 *
 * @remarks
 * Models are types only, never runtime classes, and their properties keep the wire casing (F21,
 * idioms). An optional property is `name?: T`; a nullable one is `T | null`; the two are independent,
 * as they are in the spec.
 */
export class TypeDeclarationService {
  /**
   * @param typeScriptNamingService - writes wire names as property keys.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /**
   * Writes a type reference as a TypeScript type expression.
   *
   * @param reference - the type to write.
   * @returns the expression, for example `string`, `Account | null` or `Array<string>`.
   */
  renderType(reference: TypeReference): string {
    const type = this.renderNonNullableType(reference);
    return reference.isNullable ? `${type} | null` : type;
  }

  /**
   * Lists the declared models a type reference uses, so the file using it can import them.
   *
   * @param reference - the type to search.
   * @returns the model names, in the order they appear, possibly repeated.
   */
  listModelNames(reference: TypeReference): string[] {
    switch (reference.kind) {
      case TypeReferenceKind.primitive:
        return [];
      case TypeReferenceKind.model:
        return [reference.name];
      case TypeReferenceKind.array:
        return this.listModelNames(reference.items);
      case TypeReferenceKind.object:
        return reference.properties.flatMap((property) => this.listModelNames(property.type));
    }
  }

  /**
   * Declares a model as an exported interface.
   *
   * @param model - the declared model.
   * @returns the interface declaration, one member per property in spec order.
   */
  buildModelDeclaration(model: IModelDefinition): ITypeScriptDeclaration {
    return this.buildInterface(
      model.name,
      model.description,
      model.properties.map((property) => this.buildPropertyMember(property)),
    );
  }

  /**
   * Declares a method's params type as an exported interface.
   *
   * @param name - the params type's name, for example `AccountCreateParams`.
   * @param parameters - the parameters it holds: every non-positional one, in SDK model order.
   * @returns the interface declaration.
   */
  buildParamsDeclaration(
    name: string,
    parameters: readonly IParameterModel[],
  ): ITypeScriptDeclaration {
    const members = parameters.map((parameter) =>
      this.buildPropertyMember({
        wireName: parameter.wireName,
        type: parameter.type,
        isRequired: parameter.isRequired,
        description: null,
      }),
    );
    return this.buildInterface(name, null, members);
  }

  /**
   * Writes a type expression without its `| null`.
   */
  private renderNonNullableType(reference: TypeReference): string {
    switch (reference.kind) {
      case TypeReferenceKind.primitive:
        return this.renderPrimitive(reference.primitive);
      case TypeReferenceKind.model:
        return reference.name;
      case TypeReferenceKind.array:
        return `Array<${this.renderType(reference.items)}>`;
      case TypeReferenceKind.object:
        return `{ ${reference.properties.map((property) => this.buildPropertyMember(property).code).join(' ')} }`;
    }
  }

  /**
   * Writes a scalar as its TypeScript type. JSON has one number type, so integers are `number`.
   */
  private renderPrimitive(primitive: PrimitiveKind): string {
    switch (primitive) {
      case PrimitiveKind.string:
        return 'string';
      case PrimitiveKind.integer:
      case PrimitiveKind.number:
        return 'number';
      case PrimitiveKind.boolean:
        return 'boolean';
      case PrimitiveKind.unknown:
        return 'unknown';
    }
  }

  /**
   * Writes one property as an interface member, documented by its description.
   */
  private buildPropertyMember(property: IPropertyModel): ITypeScriptMember {
    const key = this.typeScriptNamingService.toPropertyKey(property.wireName);
    const optionalMarker = property.isRequired ? '' : '?';
    return {
      docComment: property.description,
      code: `${key}${optionalMarker}: ${this.renderType(property.type)};`,
    };
  }

  /**
   * Builds an exported interface declaration.
   */
  private buildInterface(
    name: string,
    docComment: string | null,
    members: readonly ITypeScriptMember[],
  ): ITypeScriptDeclaration {
    return {
      kind: TypeScriptDeclarationKind.interface,
      name,
      isExported: true,
      docComment,
      heritage: null,
      members,
      initializer: null,
    };
  }
}
