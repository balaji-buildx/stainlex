import type { ISdkModel } from '@stainlex/sdk-model';

import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { MethodOwnedTypeService } from './method-owned-type.service.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { ResourceTypeDeclarationService } from './resource-type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';

/**
 * Writes what a resource's file exports under its class name: the `declare namespace` that
 * re-exports the resource's types and each written sub-resource's class and types, and the
 * assignments that set each sub-resource class on the resource class, in the reference SDK's shape
 * (AN `resources/beta/beta.ts`: `Beta.Models = Models;`, then `declare namespace Beta` with
 * `export { Models as Models, type BetaModelInfo as BetaModelInfo, … }`).
 *
 * @remarks
 * - It also names the types a resource's file exports, the one list `src/resources/index.ts`, a
 *   sub-resource directory's `index.ts` and the parent's namespace re-export.
 * - A sub-resource's members alias through the `<Child>API` namespace import the class property
 *   already uses (`export import Cards = CardsAPI.Cards;`, `export type Card = CardsAPI.Card;`), the
 *   form the client namespace takes (ruling OD-56), rather than the reference's named imports: no
 *   name of the child's can clash with one the parent's file declares.
 * - Only direct sub-resources are re-exported; a grandchild is reached through its parent, as
 *   `Beta.Messages.Batches` is in the reference SDK.
 */
export class ResourceNamespaceService {
  /**
   * @param resourceLayoutService - lists the written models and methods.
   * @param resourceTypeDeclarationService - names the types the methods declare.
   * @param methodOwnedTypeService - names the websocket and webhook types.
   * @param typePositionService - names each model's Param form.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly resourceTypeDeclarationService: ResourceTypeDeclarationService,
    private readonly methodOwnedTypeService: MethodOwnedTypeService,
    private readonly typePositionService: TypePositionService,
  ) {}

  /**
   * Names the types a written resource's file declares and exports: its models, each with its
   * Param form when it has one, then its methods' types, then those its websocket and webhook
   * methods own.
   *
   * @param location - the resource and where it goes.
   * @param model - the SDK model.
   * @returns the type names, in declaration order.
   */
  listExportedTypeNames(location: IResourceLocation, model: ISdkModel): string[] {
    return [
      ...this.listModelTypeNames(location.names, model),
      ...this.resourceTypeDeclarationService.listMethodTypeNames(
        this.resourceLayoutService.listWrittenMethods(location.resource.methods),
        model,
      ),
      ...this.methodOwnedTypeService.listMethodOwnedTypes(location, model).map(({ name }) => name),
    ];
  }

  /**
   * Names the types a resource name's written models are declared as: each model, then its Param
   * form when it has one (TS-2, OD-64). A models-only file such as `$shared` exports exactly these.
   *
   * @param resourcePath - the resource's name path, for example `['accounts', 'cards']`.
   * @param model - the SDK model.
   * @returns the type names, in declaration order.
   */
  listModelTypeNames(resourcePath: readonly string[], model: ISdkModel): string[] {
    return this.resourceLayoutService
      .listWrittenModels(resourcePath, model)
      .flatMap((definition) => this.typePositionService.listTypeNames(definition, model.models));
  }

  /**
   * Sets each sub-resource's class on the resource's (`Accounts.Cards = CardsAPI.Cards;`), so the
   * value the namespace declares exists at runtime.
   *
   * @param location - the resource.
   * @param children - its written sub-resources.
   * @returns one assignment per sub-resource, in order.
   */
  buildSubresourceAssignments(
    location: IResourceLocation,
    children: readonly IResourceLocation[],
  ): ITypeScriptDeclaration[] {
    return children.map(({ className }) => ({
      kind: TypeScriptDeclarationKind.assignment,
      name: `${location.className}.${className}`,
      isExported: false,
      docComment: null,
      heritage: null,
      members: [],
      initializer: `${className}API.${className}`,
    }));
  }

  /**
   * Declares the namespace that re-exports the resource's types under its class name, so
   * `Accounts.Account` names the same type as `Account`, then each sub-resource with its types, so
   * `Accounts.Cards` is the `Cards` class and `Accounts.Card` its type.
   *
   * @param location - the resource.
   * @param typeNames - the types its file declares that the namespace re-exports.
   * @param children - its written sub-resources.
   * @param model - the SDK model, for the sub-resources' types.
   * @returns the namespace declaration.
   */
  buildNamespaceDeclaration(
    location: IResourceLocation,
    typeNames: readonly string[],
    children: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptDeclaration {
    const exported = typeNames.map((typeName) => `type ${typeName} as ${typeName}`).join(', ');
    return {
      kind: TypeScriptDeclarationKind.namespace,
      name: location.className,
      isExported: true,
      docComment: null,
      heritage: null,
      members: [
        { docComment: null, code: `export { ${exported} };` },
        ...children.map((child) => this.buildSubresourceExports(child, model)),
      ],
      initializer: null,
    };
  }

  /** Re-exports one sub-resource: its class, then each type its file exports. */
  private buildSubresourceExports(child: IResourceLocation, model: ISdkModel): ITypeScriptMember {
    const { className } = child;
    const importName = `${className}API`;
    return {
      docComment: null,
      code: [
        `export import ${className} = ${importName}.${className};`,
        ...this.listExportedTypeNames(child, model).map(
          (typeName) => `export type ${typeName} = ${importName}.${typeName};`,
        ),
      ].join('\n'),
    };
  }
}
