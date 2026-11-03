import {
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectTypeReference,
  type IParameterModel,
  type IPropertyModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
  writerGlobalTypeNames,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { INestedTypeHolder } from '../interfaces/i-nested-type-holder.js';
import type { ITypeMemberWriter } from '../interfaces/i-type-member-writer.js';
import type { ITypeRenderer } from '../interfaces/i-type-renderer.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { ComposedTypeService } from './composed-type.service.js';
import type { LiteralTypeService } from './literal-type.service.js';
import type { NestedTypeDeclarationService } from './nested-type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Writes the SDK model's types as TypeScript: type expressions, model interfaces and params
 * interfaces.
 *
 * @remarks
 * Models are types only, never runtime classes, and their properties keep the wire casing (F21,
 * idioms). An optional property is `name?: T`; a nullable one is `T | null`; the two are independent,
 * as they are in the spec.
 *
 * F7's shapes, by the writer rule:
 * - an enum is a union of its members' literals (`'end_turn' | 'max_tokens'`) and a constant is its
 *   literal type (`'model'`), both written by `LiteralTypeService`;
 * - a declared model that is an enum, a constant, a primitive or an array is a type alias
 *   (`export type StopReason = …;`);
 * - an object with no properties and `additionalProperties` is a map, `Record<string, T>`;
 * - an `allOf` composing declared models, and a part no object can merge (`unmergedTypes`), are
 *   written by `ComposedTypeService`: `interface X extends A, B` for a model whose composed models
 *   are all interfaces, else `A & B & { … } & (U)`;
 * - properties beside `additionalProperties` (D41) are never widened to `unknown` or emptied:
 *   `TypeShapeService` lists them for `UnwritableShapeFinderService`, and a
 *   target with any is not written. The writing methods guard against them with
 *   `UnwritableSdkModelException` only where they could not go on.
 *
 * F8's carried fields, by the same rule: an `x-stainless-empty-object` object (F19) is listed too.
 * The Go, Terraform and pagination fields change nothing here.
 */
export class TypeDeclarationService implements ITypeMemberWriter, ITypeRenderer {
  /**
   * @param typeScriptNamingService - writes wire names as property keys.
   * @param nestedTypeDeclarationService - declares the namespaces of nested types.
   * @param literalTypeService - writes the literal types of enums and constants.
   * @param composedTypeService - writes `allOf` compositions and intersections.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly nestedTypeDeclarationService: NestedTypeDeclarationService,
    private readonly literalTypeService: LiteralTypeService,
    private readonly composedTypeService: ComposedTypeService,
  ) {}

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
        return this.listObjectModelNames(reference);
      case TypeReferenceKind.union:
        return reference.variants.flatMap((variant) => this.listModelNames(variant.type));
      case TypeReferenceKind.enum:
      case TypeReferenceKind.constant:
        return [];
    }
  }

  /**
   * Lists the declared models an inline object uses: those it composes, those its unmerged parts
   * use, then its properties' and its extra properties'.
   */
  private listObjectModelNames(reference: IObjectTypeReference): string[] {
    return [
      ...reference.composedModels.map(({ name }) => name),
      ...reference.unmergedTypes.flatMap((type) => this.listModelNames(type)),
      ...reference.properties.flatMap((property) => this.listModelNames(property.type)),
      ...(reference.additionalProperties === null
        ? []
        : this.listModelNames(reference.additionalProperties)),
    ];
  }

  /**
   * Declares a model: an exported interface of its properties, a type alias of the model an alias
   * model re-exports, or a type alias of its enum, constant, primitive or array type. A deprecated
   * model's doc comment carries `@deprecated` and its message. A model composing declared models
   * extends them when they are all interfaces, else it is a type alias of the intersection.
   *
   * @param model - the declared model.
   * @param models - every declared model of the SDK model, which says what an interface can extend.
   * @returns the declaration, one member per property in spec order.
   * @throws UnwritableSdkModelException for a model whose schema is another model or an empty
   *   object, which the unwritable-shape finder lists first.
   */
  buildModelDeclaration(
    model: IModelDefinition,
    models: readonly IModelDefinition[],
  ): ITypeScriptDeclaration {
    const docComment = this.buildModelDocComment(model);
    const { aliasOf, nonObjectType } = model;
    if (aliasOf !== null) {
      return this.buildTypeAlias(model.name, docComment, aliasOf);
    }
    if (nonObjectType !== null) {
      if (!this.isTypeAliasType(nonObjectType)) {
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `model ${model.name}`,
          `its schema is a ${nonObjectType.kind}, not an object or a type alias`,
        );
      }
      return this.buildTypeAlias(model.name, docComment, this.renderType(nonObjectType));
    }
    return this.buildObjectDeclaration(model.name, docComment, model, models);
  }

  /**
   * Declares an object that may compose declared models: an interface with the models as its
   * `extends`, or a type alias of the intersection when an interface cannot extend them.
   */
  private buildObjectDeclaration(
    name: string,
    docComment: string | null,
    source: IComposedTypeSource,
    models: readonly IModelDefinition[],
  ): ITypeScriptDeclaration {
    const heritage = this.composedTypeService.buildHeritage(source, models);
    if (this.isComposed(source) && heritage === null) {
      return this.buildTypeAlias(name, docComment, this.renderComposedObject(source));
    }
    const members = source.properties.map((property) => this.buildPropertyMember(property));
    return { ...this.buildInterface(name, docComment, members), heritage };
  }

  /**
   * Whether a declared model whose schema is not an object is written as a type alias: an enum, a
   * constant, a primitive, an array or a union. Another model and an empty object are not, and the
   * unwritable-shape finder lists them.
   *
   * @param type - the model's `nonObjectType`.
   * @returns `true` for a type alias.
   */
  isTypeAliasType(type: TypeReference): boolean {
    return (
      type.kind === TypeReferenceKind.enum ||
      type.kind === TypeReferenceKind.constant ||
      type.kind === TypeReferenceKind.primitive ||
      type.kind === TypeReferenceKind.array ||
      type.kind === TypeReferenceKind.union
    );
  }

  /**
   * Declares a method's response type under its inferred name: an interface for an object with
   * named properties only, else a type alias of the type. An object composing models or holding a
   * part no object can merge is a type alias of the intersection.
   *
   * @param name - the inferred name, for example `AccountListResponse`.
   * @param type - the response type, which is not a model.
   * @returns the declaration.
   */
  buildResponseDeclaration(name: string, type: TypeReference): ITypeScriptDeclaration {
    if (
      type.kind === TypeReferenceKind.object &&
      type.additionalProperties === null &&
      this.isComposed(type)
    ) {
      const nullable = type.isNullable ? ' | null' : '';
      return this.buildTypeAlias(name, null, `${this.renderComposedObject(type)}${nullable}`);
    }
    if (this.isInterfaceResponse(type)) {
      return this.buildInterface(
        name,
        null,
        type.properties.map((property) => this.buildPropertyMember(property)),
      );
    }
    return this.buildTypeAlias(name, null, this.renderType(type));
  }

  /** Whether a type composes declared models or holds a part no object can merge. */
  private isComposed(
    source: Pick<IComposedTypeSource, 'composedModels' | 'unmergedTypes'>,
  ): boolean {
    return source.composedModels.length > 0 || source.unmergedTypes.length > 0;
  }

  /**
   * Declares the namespace of a named type's nested types, as Stainless SDKs write them:
   * `export namespace AccountCreateParams { export interface Address {…} }`, used as
   * `AccountCreateParams.Address` (F7).
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param holders - the properties, or the union, whose named inline objects are declared, at every
   *   depth.
   * @returns the namespace, or nothing when none holds a named object. A nested object an
   *   interface cannot hold, or one named like a model it uses, is listed by
   *   `TypeShapeService.listNestedShapes` first.
   */
  buildNestedNamespaces(
    rootName: string,
    holders: readonly INestedTypeHolder[],
  ): ITypeScriptDeclaration[] {
    return this.nestedTypeDeclarationService.buildNestedNamespaces(rootName, holders, this);
  }

  /**
   * Reads a method's response type as what holds the inline objects its namespace declares: an
   * object's properties, or a union itself (its inline object variants are nested types).
   *
   * @param responseType - the response type.
   * @param specPointer - the method's pointer, which locates a union's findings.
   * @returns the holders; none for any other type.
   */
  toResponseHolders(
    responseType: TypeReference,
    specPointer: string | null,
  ): readonly INestedTypeHolder[] {
    if (responseType.kind === TypeReferenceKind.union) {
      return [{ type: responseType, specPointer }];
    }
    return responseType.kind === TypeReferenceKind.object ? responseType.properties : [];
  }

  /**
   * Whether a method whose body composes declared models has a required field among theirs, so its
   * params argument cannot be left out.
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param models - every declared model of the SDK model.
   * @returns `true` when one of their fields is required.
   */
  hasRequiredComposedProperty(
    composedModels: readonly IModelTypeReference[],
    models: readonly IModelDefinition[],
  ): boolean {
    return this.composedTypeService.hasRequiredProperty({ composedModels }, models);
  }

  /**
   * Whether the caller must pass a parameter: it is required on the wire, or soft-required, which
   * the signature requires without the wire enforcing it (F6). The one rule every params field,
   * params argument and generated test follows.
   *
   * @param parameter - the parameter.
   * @returns whether the signature requires it.
   */
  isRequiredInSignature(parameter: IParameterModel): boolean {
    return parameter.isRequired || parameter.isSoftRequired;
  }

  /**
   * Declares a method's params type as an exported interface, extending the models its body
   * composes, or as a type alias of the intersection when an interface cannot extend them.
   *
   * @param name - the params type's name, for example `AccountCreateParams`.
   * @param parameters - the parameters it holds: every non-positional one, in SDK model order. A
   *   soft-required one is a required field (F6).
   * @param composedModels - the models the body composes, `IMethodModel.paramsComposedModels`.
   * @param models - every declared model of the SDK model, which says what an interface can extend.
   * @returns the declaration.
   */
  buildParamsDeclaration(
    name: string,
    parameters: readonly IParameterModel[],
    composedModels: readonly IModelTypeReference[],
    models: readonly IModelDefinition[],
  ): ITypeScriptDeclaration {
    const source = {
      properties: this.toParamsProperties(parameters),
      composedModels,
      unmergedTypes: [],
    };
    return this.buildObjectDeclaration(name, null, source, models);
  }

  /**
   * Reads a params type's fields as the properties of its interface: each required when the
   * signature requires it (`isRequiredInSignature`), undocumented, with no Terraform data.
   *
   * @param parameters - the non-positional parameters, in SDK model order.
   * @returns one property per parameter, in the same order.
   */
  toParamsProperties(parameters: readonly IParameterModel[]): IPropertyModel[] {
    return parameters.map((parameter) => ({
      wireName: parameter.wireName,
      specPointer: parameter.specPointer,
      type: parameter.type,
      isRequired: this.isRequiredInSignature(parameter),
      description: null,
      paginationPurpose: parameter.paginationPurpose,
      terraform: null,
    }));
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
        return `${writerGlobalTypeNames.array}<${this.renderType(reference.items)}>`;
      case TypeReferenceKind.object:
        return this.renderObjectReference(reference);
      case TypeReferenceKind.enum:
        return this.literalTypeService.renderEnum(reference);
      case TypeReferenceKind.constant:
        return this.literalTypeService.renderConstant(reference);
      case TypeReferenceKind.union:
        return this.literalTypeService.renderUnion(reference, this);
    }
  }

  /**
   * Writes an object: by its nested name when it has one (`AccountCreateParams.Address`), else
   * inline.
   */
  private renderObjectReference(reference: IObjectTypeReference): string {
    const { nestedName } = reference;
    return nestedName === null
      ? this.renderObject(reference)
      : [...nestedName.parentNames, nestedName.name].join('.');
  }

  /**
   * Writes an inline object: its properties, a map when it has only `additionalProperties`, or the
   * intersection when it composes declared models or holds a part no object can merge.
   */
  private renderObject(reference: IObjectTypeReference): string {
    const { properties, additionalProperties } = reference;
    if (additionalProperties !== null) {
      return `${writerGlobalTypeNames.map}<string, ${this.renderType(additionalProperties)}>`;
    }
    return this.composedTypeService.renderComposed(
      reference,
      this.renderProperties(properties),
      this,
    );
  }

  /** {@inheritDoc ITypeMemberWriter.renderComposedObject} */
  renderComposedObject(source: IComposedTypeSource): string {
    const members = this.nestedTypeDeclarationService.renderMembers(source.properties, this);
    return this.composedTypeService.renderComposed(source, `{\n${members}\n}`, this);
  }

  /** Writes properties as an object type: `{ id: string; name?: string; }`. */
  private renderProperties(properties: readonly IPropertyModel[]): string {
    return `{ ${properties.map((property) => this.buildPropertyMember(property).code).join(' ')} }`;
  }

  /**
   * Whether a response type is declared as an interface of its properties: a non-nullable object
   * with no `additionalProperties`, composing no model and holding no part no object can merge; any
   * other is a type alias.
   *
   * @param type - the response type.
   * @returns `true` for an interface.
   */
  isInterfaceResponse(type: TypeReference): type is IObjectTypeReference {
    return (
      type.kind === TypeReferenceKind.object &&
      !type.isNullable &&
      type.additionalProperties === null &&
      type.composedModels.length === 0 &&
      type.unmergedTypes.length === 0
    );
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

  /** {@inheritDoc ITypeMemberWriter.buildPropertyMember} */
  buildPropertyMember(property: IPropertyModel): ITypeScriptMember {
    const key = this.typeScriptNamingService.toPropertyKey(property.wireName);
    const optionalMarker = property.isRequired ? '' : '?';
    return {
      docComment: property.description,
      code: `${key}${optionalMarker}: ${this.renderType(property.type)};`,
    };
  }

  /**
   * Writes a model's doc comment: its description, then `@deprecated` with any message.
   */
  private buildModelDocComment(model: IModelDefinition): string | null {
    if (model.deprecation === null) {
      return model.description;
    }
    const deprecated =
      model.deprecation === '' ? '@deprecated' : `@deprecated ${model.deprecation}`;
    return model.description === null ? deprecated : `${model.description}\n\n${deprecated}`;
  }

  /**
   * Builds an exported type alias declaration.
   */
  private buildTypeAlias(
    name: string,
    docComment: string | null,
    initializer: string,
  ): ITypeScriptDeclaration {
    return {
      ...this.buildInterface(name, docComment, []),
      kind: TypeScriptDeclarationKind.typeAlias,
      initializer,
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
