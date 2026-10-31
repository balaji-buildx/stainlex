import {
  type IModelDefinition,
  type IObjectTypeReference,
  type IParameterModel,
  type IPropertyModel,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';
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
 * - a union, an `allOf` composing declared models, a part no object can merge (`unmergedTypes`), a
 *   declared model whose schema is not an object, and properties beside `additionalProperties`
 *   (D41) are refused with `UnwritableSdkModelException`, never widened to `unknown` or emptied.
 */
export class TypeDeclarationService {
  /**
   * @param typeScriptNamingService - writes wire names as property keys.
   * @param sourceFileRendererService - writes the doc comments of nested types' members.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly sourceFileRendererService: SourceFileRendererService,
  ) {}

  /**
   * Writes a type reference as a TypeScript type expression.
   *
   * @param reference - the type to write.
   * @returns the expression, for example `string`, `Account | null` or `Array<string>`.
   * @throws UnwritableSdkModelException for a union, a composition of declared models, or an object
   *   with both properties and `additionalProperties`.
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
   * @throws UnwritableSdkModelException for a model whose schema is not an object, one that
   *   composes declared models or has `additionalProperties`, which an interface of its properties
   *   would drop, and one linked to a params model, whose conversion helpers are not written yet.
   */
  buildModelDeclaration(model: IModelDefinition): ITypeScriptDeclaration {
    const subject = `model ${model.name}`;
    if (model.paramsModelName !== null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `param_model ${model.paramsModelName} needs conversion helpers, which are written from F21 (M1b)`,
      );
    }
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
        subject,
        `a declared model whose schema is a ${model.nonObjectType.kind}, not an object, is written from F21 (M1b)`,
      );
    }
    this.assertObjectWritable(subject, model, true);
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
   * @throws UnwritableSdkModelException for a type this writer cannot write.
   */
  buildResponseDeclaration(name: string, type: TypeReference): ITypeScriptDeclaration {
    if (
      type.kind === TypeReferenceKind.object &&
      !type.isNullable &&
      type.additionalProperties === null
    ) {
      this.assertObjectWritable(`response type ${name}`, type, true);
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
   * @returns the namespace, or nothing when no property holds a named object.
   * @throws UnwritableSdkModelException for a nested object an interface cannot hold.
   */
  buildNestedNamespaces(
    rootName: string,
    properties: readonly IPropertyModel[],
  ): ITypeScriptDeclaration[] {
    const members = this.buildNestedMembers(rootName, properties);
    return members.length === 0
      ? []
      : [
          {
            ...this.buildInterface(rootName, null, members),
            kind: TypeScriptDeclarationKind.typeNamespace,
          },
        ];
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
        return this.renderObjectReference(reference);
      case TypeReferenceKind.enum:
        return this.renderPrimitive(reference.primitive);
      case TypeReferenceKind.constant:
        return this.renderLiteral(reference.value);
      case TypeReferenceKind.union:
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `a union of ${reference.variants.map(({ name }) => name).join(', ')}`,
          'union types are written from F21 (M1b)',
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
    this.assertObjectWritable('an inline object', reference, false);
    const { properties, additionalProperties } = reference;
    if (additionalProperties !== null) {
      return `Record<string, ${this.renderType(additionalProperties)}>`;
    }
    return `{ ${properties.map((property) => this.buildPropertyMember(property).code).join(' ')} }`;
  }

  /**
   * Refuses an object whose type would lose part of it: composed models, or extra properties beside
   * named ones. A declared model's interface cannot hold extra properties either.
   *
   * @param subject - what is being written, for the refusal.
   * @param reference - the object, or a declared model, which has the same three fields.
   * @param isInterface - whether it is written as an interface, which cannot be a map.
   */
  private assertObjectWritable(
    subject: string,
    reference: Pick<
      IObjectTypeReference,
      'composedModels' | 'unmergedTypes' | 'additionalProperties' | 'properties'
    >,
    isInterface: boolean,
  ): void {
    const { composedModels, unmergedTypes, additionalProperties, properties } = reference;
    if (unmergedTypes.length > 0) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `an intersection with a ${unmergedTypes.map(({ kind }) => kind).join(', ')} (allOf, or oneOf/anyOf beside properties) is written from F21 (M1b)`,
      );
    }
    if (composedModels.length > 0) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        `allOf composition of ${composedModels.map(({ name }) => name).join(', ')} is written from F21 (M1b)`,
      );
    }
    if (additionalProperties !== null && (isInterface || properties.length > 0)) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        subject,
        'properties together with additionalProperties are written from F7 in M1b (D41)',
      );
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
   * Writes the nested types under one parent: each one's interface, then the namespace of its own
   * nested types.
   */
  private buildNestedMembers(
    parentPath: string,
    properties: readonly IPropertyModel[],
  ): ITypeScriptMember[] {
    return this.listNestedObjects(properties).flatMap((object) => {
      const name = object.nestedName?.name ?? '';
      const path = `${parentPath}.${name}`;
      this.assertObjectWritable(`nested type ${path}`, object, true);
      const inner = this.buildNestedMembers(path, object.properties);
      const innerCode = inner.map(({ code }) => code).join('\n\n');
      return [
        {
          docComment: null,
          code: `export interface ${name} {\n${this.renderMembers(object.properties)}\n}`,
        },
        ...(inner.length === 0
          ? []
          : [{ docComment: null, code: `export namespace ${name} {\n${innerCode}\n}` }]),
      ];
    });
  }

  /** Writes the properties of a nested interface, each after its doc comment. */
  private renderMembers(properties: readonly IPropertyModel[]): string {
    return properties
      .map((property) => {
        const member = this.buildPropertyMember(property);
        return `${this.sourceFileRendererService.renderDocComment(member.docComment)}${member.code}`;
      })
      .join('\n\n');
  }

  /** Lists the named objects the properties hold, directly or as array items, in order. */
  private listNestedObjects(properties: readonly IPropertyModel[]): IObjectTypeReference[] {
    return properties.flatMap(({ type }) => this.findNestedObject(type));
  }

  /** The named object a property's type is, or holds as an array's item. */
  private findNestedObject(type: TypeReference): IObjectTypeReference[] {
    if (type.kind === TypeReferenceKind.array) {
      return this.findNestedObject(type.items);
    }
    return type.kind === TypeReferenceKind.object && type.nestedName !== null ? [type] : [];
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
