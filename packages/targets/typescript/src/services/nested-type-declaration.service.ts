import {
  type IObjectTypeReference,
  type IPropertyModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { INestedTypeDeclaration } from '../interfaces/i-nested-type-declaration.js';
import type { ITypeMemberWriter } from '../interfaces/i-type-member-writer.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';

/**
 * Declares the nested types of a named type as Stainless SDKs write them (F7):
 * `export namespace AccountCreateParams { export interface Address {…} }`, used as
 * `AccountCreateParams.Address`.
 *
 * @remarks
 * Each nested type's interface comes first, then the namespace of its own nested types. A nested
 * type named like a model one of the namespace's types uses is refused: inside the namespace the
 * name would mean the nested type, so the model could not be reached. The members are written by
 * the `ITypeMemberWriter` passed in, so property and type rendering stay in one place.
 */
export class NestedTypeDeclarationService {
  /**
   * @param sourceFileRendererService - writes the doc comments of nested types' members.
   */
  constructor(private readonly sourceFileRendererService: SourceFileRendererService) {}

  /**
   * Declares the namespace of a named type's nested types.
   *
   * @param rootName - the named type, for example `AccountCreateParams`.
   * @param properties - its properties, whose named inline objects are declared, at every depth.
   * @param writer - writes each property and checks each nested object.
   * @returns the namespace, or nothing when no property holds a named object.
   * @throws UnwritableSdkModelException for a nested object an interface cannot hold, or one that
   *   would hide a model.
   */
  buildNestedNamespaces(
    rootName: string,
    properties: readonly IPropertyModel[],
    writer: ITypeMemberWriter,
  ): ITypeScriptDeclaration[] {
    this.assertNoHiddenModel(rootName, properties, writer);
    const members = this.buildNestedMembers(rootName, properties, writer);
    if (members.length === 0) {
      return [];
    }
    return [
      {
        kind: TypeScriptDeclarationKind.typeNamespace,
        name: rootName,
        isExported: true,
        docComment: null,
        heritage: null,
        members,
        initializer: null,
      },
    ];
  }

  /**
   * Writes the nested types under one parent: each one's interface, then the namespace of its own
   * nested types.
   */
  private buildNestedMembers(
    parentPath: string,
    properties: readonly IPropertyModel[],
    writer: ITypeMemberWriter,
  ): ITypeScriptMember[] {
    return this.listNestedObjects(properties).flatMap((object) => {
      const name = object.nestedName?.name ?? '';
      const path = `${parentPath}.${name}`;
      writer.assertObjectWritable(`nested type ${path}`, object, true);
      const inner = this.buildNestedMembers(path, object.properties, writer);
      const innerCode = inner.map(({ code }) => code).join('\n\n');
      return [
        {
          docComment: null,
          code: `export interface ${name} {\n${this.renderMembers(object.properties, writer)}\n}`,
        },
        ...(inner.length === 0
          ? []
          : [{ docComment: null, code: `export namespace ${name} {\n${innerCode}\n}` }]),
      ];
    });
  }

  /** Writes the properties of a nested interface, each after its doc comment. */
  private renderMembers(properties: readonly IPropertyModel[], writer: ITypeMemberWriter): string {
    return properties
      .map((property) => {
        const member = writer.buildPropertyMember(property);
        return `${this.sourceFileRendererService.renderDocComment(member.docComment)}${member.code}`;
      })
      .join('\n\n');
  }

  /**
   * Refuses a nested type named like a model a nested type uses, which TypeScript would silently
   * resolve to the nested type instead.
   */
  private assertNoHiddenModel(
    rootName: string,
    properties: readonly IPropertyModel[],
    writer: ITypeMemberWriter,
  ): void {
    const nestedTypes = this.listNestedTypes(rootName, properties);
    const usedModelNames = nestedTypes.flatMap(({ object }) =>
      object.properties.flatMap((property) => writer.listModelNames(property.type)),
    );
    const hiding = nestedTypes.find(({ object }) =>
      usedModelNames.includes(object.nestedName?.name ?? ''),
    );
    if (hiding !== undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `nested type ${hiding.path}`,
        `inside namespace ${rootName} it would hide the model ${hiding.object.nestedName?.name ?? ''}, which a nested type uses; rename the property or the model`,
      );
    }
  }

  /** Lists every nested type under a parent, at every depth, with its dotted path. */
  private listNestedTypes(
    parentPath: string,
    properties: readonly IPropertyModel[],
  ): INestedTypeDeclaration[] {
    return this.listNestedObjects(properties).flatMap((object) => {
      const path = `${parentPath}.${object.nestedName?.name ?? ''}`;
      return [{ path, object }, ...this.listNestedTypes(path, object.properties)];
    });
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
}
