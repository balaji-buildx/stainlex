import {
  type IModelDefinition,
  type IObjectTypeReference,
  type IParameterModel,
  type IPropertyModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
  writerGlobalTypeNames,
} from '@stainlex/sdk-model';
import {
  type IUnwritableShape,
  UnwritableSdkModelException,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeMemberWriter } from '../interfaces/i-type-member-writer.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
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
 * - an enum keeps M0's output, its primitive type, until F21's literal unions (M1b; a ruling);
 * - a constant is its literal type (`'model'`);
 * - an object with no properties and `additionalProperties` is a map, `Record<string, T>`;
 * - a union, an `allOf` composing declared models, a part no object can merge (`unmergedTypes`) and
 *   properties beside `additionalProperties` (D41) are never widened to `unknown` or emptied:
 *   `listTypeShapes` and `listObjectShapes` list them for `UnwritableShapeFinderService`, and a
 *   target with any is not written. The writing methods guard against them with
 *   `UnwritableSdkModelException` only where they could not go on.
 *
 * F8's carried fields, by the same rule: an `x-stainless-empty-object` object (F19) is listed too.
 * The Go, Terraform and pagination fields change nothing here.
 */
export class TypeDeclarationService implements ITypeMemberWriter {
  /**
   * @param typeScriptNamingService - writes wire names as property keys.
   * @param nestedTypeDeclarationService - declares the namespaces of nested types.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly nestedTypeDeclarationService: NestedTypeDeclarationService,
  ) {}

  /**
   * Writes a type reference as a TypeScript type expression.
   *
   * @param reference - the type to write.
   * @returns the expression, for example `string`, `Account | null` or `Array<string>`.
   * @throws UnwritableSdkModelException for a union, which `listTypeShapes` lists first.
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
   * Lists the declared models an inline object uses: those it composes, then its properties' and
   * its extra properties'.
   */
  private listObjectModelNames(reference: IObjectTypeReference): string[] {
    return [
      ...reference.composedModels.map(({ name }) => name),
      ...reference.properties.flatMap((property) => this.listModelNames(property.type)),
      ...(reference.additionalProperties === null
        ? []
        : this.listModelNames(reference.additionalProperties)),
    ];
  }

  /**
   * Writes a constant's value as a TypeScript literal: a string single-quoted, as the formatter
   * would write it.
   *
   * @param value - the constant's value.
   * @returns the literal, for example `'model'`, `3` or `true`.
   */
  renderLiteral(value: string | number | boolean): string {
    return typeof value === 'string' ? `'${value.replace(/[\\']/g, '\\$&')}'` : String(value);
  }

  /**
   * Declares a model: an exported interface of its properties, or a type alias of the model an alias
   * model re-exports. A deprecated model's doc comment carries `@deprecated` and its message.
   *
   * @param model - the declared model.
   * @returns the declaration, one member per property in spec order.
   * @throws UnwritableSdkModelException for a model whose schema is not an object, which the
   *   unwritable-shape finder lists first.
   */
  buildModelDeclaration(model: IModelDefinition): ITypeScriptDeclaration {
    const docComment = this.buildModelDocComment(model);
    if (model.aliasOf !== null) {
      return {
        ...this.buildInterface(model.name, docComment, []),
        kind: TypeScriptDeclarationKind.typeAlias,
        initializer: model.aliasOf,
      };
    }
    if (model.nonObjectType !== null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `model ${model.name}`,
        `its schema is a ${model.nonObjectType.kind}, not an object`,
      );
    }
    return this.buildInterface(
      model.name,
      docComment,
      model.properties.map((property) => this.buildPropertyMember(property)),
    );
  }

  /**
   * Declares a method's response type under its inferred name: an interface for an object with
   * named properties only, else a type alias of the type.
   *
   * @param name - the inferred name, for example `AccountListResponse`.
   * @param type - the response type, which is not a model.
   * @returns the declaration.
   */
  buildResponseDeclaration(name: string, type: TypeReference): ITypeScriptDeclaration {
    if (this.isInterfaceResponse(type)) {
      return this.buildInterface(
        name,
        null,
        type.properties.map((property) => this.buildPropertyMember(property)),
      );
    }
    return {
      ...this.buildInterface(name, null, []),
      kind: TypeScriptDeclarationKind.typeAlias,
      initializer: this.renderType(type),
    };
  }

  /**
   * Declares the namespace of a named type's nested types, as Stainless SDKs write them:
   * `export namespace AccountCreateParams { export interface Address {…} }`, used as
   * `AccountCreateParams.Address` (F7).
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param properties - its properties, whose named inline objects are declared, at every depth.
   * @returns the namespace, or nothing when no property holds a named object. A nested object an
   *   interface cannot hold, or one named like a model it uses, is listed by
   *   `listNestedShapes` first.
   */
  buildNestedNamespaces(
    rootName: string,
    properties: readonly IPropertyModel[],
  ): ITypeScriptDeclaration[] {
    return this.nestedTypeDeclarationService.buildNestedNamespaces(rootName, properties, this);
  }

  /**
   * Lists what the namespace of a named type's nested types cannot hold, as
   * `buildNestedNamespaces` would declare it.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param properties - its properties, whose named inline objects are declared, at every depth.
   * @returns the shapes, nested type by nested type, depth first.
   */
  listNestedShapes(rootName: string, properties: readonly IPropertyModel[]): IUnwritableShape[] {
    return this.nestedTypeDeclarationService.listNestedShapes(rootName, properties, this);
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
   * Declares a method's params type as an exported interface.
   *
   * @param name - the params type's name, for example `AccountCreateParams`.
   * @param parameters - the parameters it holds: every non-positional one, in SDK model order. A
   *   soft-required one is a required field (F6).
   * @returns the interface declaration.
   */
  buildParamsDeclaration(
    name: string,
    parameters: readonly IParameterModel[],
  ): ITypeScriptDeclaration {
    const members = this.toParamsProperties(parameters).map((property) =>
      this.buildPropertyMember(property),
    );
    return this.buildInterface(name, null, members);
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
        return this.renderPrimitive(reference.primitive);
      case TypeReferenceKind.constant:
        return this.renderLiteral(reference.value);
      case TypeReferenceKind.union:
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `a union of ${reference.variants.map(({ name }) => name).join(', ')}`,
          'union types are listed by listTypeShapes',
        );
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
   * Writes an inline object: its properties, or a map when it has only `additionalProperties`.
   */
  private renderObject(reference: IObjectTypeReference): string {
    const { properties, additionalProperties } = reference;
    if (additionalProperties !== null) {
      return `${writerGlobalTypeNames.map}<string, ${this.renderType(additionalProperties)}>`;
    }
    return `{ ${properties.map((property) => this.buildPropertyMember(property).code).join(' ')} }`;
  }

  /**
   * Whether a response type is declared as an interface of its properties: a non-nullable object
   * with no `additionalProperties`; any other is a type alias.
   *
   * @param type - the response type.
   * @returns `true` for an interface.
   */
  isInterfaceResponse(type: TypeReference): type is IObjectTypeReference {
    return (
      type.kind === TypeReferenceKind.object &&
      !type.isNullable &&
      type.additionalProperties === null
    );
  }

  /** {@inheritDoc ITypeMemberWriter.listTypeShapes} */
  listTypeShapes(
    reference: TypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    if (reference.kind === TypeReferenceKind.union) {
      const variantNames = reference.variants.map(({ name }) => name).join(', ');
      return [
        toUnwritableShape(
          UnwritableShapeKind.union,
          specPointer,
          `${subject}: a union of ${variantNames}`,
        ),
      ];
    }
    if (reference.kind === TypeReferenceKind.array) {
      return this.listTypeShapes(reference.items, subject, specPointer);
    }
    const isInlineObject =
      reference.kind === TypeReferenceKind.object && reference.nestedName === null;
    return isInlineObject ? this.listInlineObjectShapes(reference, subject, specPointer) : [];
  }

  /**
   * Lists what an inline object, written in place, cannot hold, and what its members' types cannot.
   */
  private listInlineObjectShapes(
    reference: IObjectTypeReference,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { additionalProperties, properties } = reference;
    return [
      ...this.listObjectShapes(`${subject}, an inline object`, reference, false, specPointer),
      ...(additionalProperties === null
        ? properties.flatMap((property) =>
            this.listTypeShapes(property.type, subject, property.specPointer),
          )
        : this.listTypeShapes(additionalProperties, subject, specPointer)),
    ];
  }

  /** {@inheritDoc ITypeMemberWriter.listObjectShapes} */
  listObjectShapes(
    subject: string,
    reference: Pick<
      IObjectTypeReference,
      'composedModels' | 'unmergedTypes' | 'additionalProperties' | 'properties' | 'isEmptyObject'
    >,
    isInterface: boolean,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { composedModels, unmergedTypes, additionalProperties, properties } = reference;
    const hasExtraProperties =
      additionalProperties !== null && (isInterface || properties.length > 0);
    const reasons: Array<[UnwritableShapeKind, boolean, string]> = [
      [
        UnwritableShapeKind.emptyObject,
        reference.isEmptyObject,
        'an x-stainless-empty-object object',
      ],
      [
        UnwritableShapeKind.intersection,
        unmergedTypes.length > 0,
        `an intersection with a ${unmergedTypes.map(({ kind }) => kind).join(', ')} (allOf, or oneOf/anyOf beside properties)`,
      ],
      [
        UnwritableShapeKind.composition,
        composedModels.length > 0,
        `an allOf composition of ${composedModels.map(({ name }) => name).join(', ')}`,
      ],
      [
        UnwritableShapeKind.propertiesWithAdditionalProperties,
        hasExtraProperties,
        'properties together with additionalProperties (D41)',
      ],
    ];
    return reasons.flatMap(([kind, isPresent, reason]) =>
      isPresent ? [toUnwritableShape(kind, specPointer, `${subject}: ${reason}`)] : [],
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
