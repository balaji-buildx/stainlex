import {
  type IMethodModel,
  type IModelDefinition,
  type ISdkModel,
  isParamsField,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { findWrittenWebSocketMethod } from '../constants/web-socket-method.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { IWebSocketType } from '../interfaces/i-web-socket-type.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypePositionService } from './type-position.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Declares the types a resource file (or `top-level.ts`) owns, and lists the models those types use:
 * the models a resource declares, and its methods' response and params types.
 *
 * @remarks
 * An alias method reuses its target's types, so the types of a method and its aliases are declared
 * once, by the first of them the file writes: the target, or an alias when the target is excluded
 * from TypeScript (F6, acceptance 3).
 *
 * A paginated method whose item is a declared model also declares the alias of its page,
 * `export type CardsPage = CursorPage<Card>` (F13), once per file however many methods share it.
 *
 * A model with a `param_model` is written as its params model in a method's params type, and the
 * file imports the params model there; a declared model, a response type and a nested response type
 * name the models their spec names (F7, F21).
 *
 * A resource with a written websocket method also declares its event unions and its handshake query
 * (F14), each as a response type is declared: the client's events and the query in the request
 * position, the server's events in the response position.
 */
export class ResourceTypeDeclarationService {
  /**
   * @param resourceLayoutService - lists the models TypeScript writes.
   * @param typeDeclarationService - declares each type.
   * @param typePositionService - builds each type's scope and lists the models a type uses.
   * @param typeScriptNamingService - names each page alias and page class.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly typePositionService: TypePositionService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
  ) {}

  /**
   * Names the types a list of methods declares: each response type with an inferred name, then each
   * params type, then each page alias.
   *
   * @param methods - the written methods of one resource or of the client.
   * @param model - the SDK model, whose casing names the page aliases.
   * @returns the type names, in declaration order; one set per method and its aliases.
   */
  listMethodTypeNames(methods: readonly IMethodModel[], model: ISdkModel): string[] {
    const declaringMethods = this.listDeclaringMethods(methods);
    return [
      ...declaringMethods.flatMap(({ responseTypeName }) =>
        responseTypeName === null ? [] : [responseTypeName],
      ),
      ...declaringMethods.flatMap(({ paramsTypeName }) =>
        paramsTypeName === null ? [] : [paramsTypeName],
      ),
      ...this.buildPageAliasDeclarations(declaringMethods, model).map(({ name }) => name),
    ];
  }

  /**
   * Declares the models a resource declares that TypeScript writes, each with its nested types.
   *
   * @param resourcePath - the declaring resource's snake_case names from the top.
   * @param model - the SDK model.
   * @returns the declarations, in the SDK model's order.
   */
  buildModelDeclarations(
    resourcePath: readonly string[],
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    const scope = this.typePositionService.buildSharedTypeScope(model.models);
    return this.resourceLayoutService
      .listWrittenModels(resourcePath, model)
      .flatMap((definition) => [
        this.typeDeclarationService.buildModelDeclaration(definition, scope),
        ...this.typeDeclarationService.buildNestedNamespaces(
          definition.name,
          definition.nonObjectType === null
            ? [
                ...definition.properties,
                ...definition.unmergedTypes.map((type) => ({
                  type,
                  specPointer: definition.specPointer,
                })),
              ]
            : [{ type: definition.nonObjectType, specPointer: definition.specPointer }],
          scope,
        ),
      ]);
  }

  /**
   * Declares the methods' own types: every response type with an inferred name, then every params
   * type, each with its nested types.
   *
   * @param methods - the written methods of one resource or of the client.
   * @param model - the SDK model, whose interface models a params type may extend and whose models
   *   have params models.
   * @returns the declarations; one set per method and its aliases.
   */
  buildMethodTypeDeclarations(
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    const declaringMethods = this.listDeclaringMethods(methods);
    const requestScope = this.typePositionService.buildScope(TypePosition.request, model.models);
    const responseScope = this.typePositionService.buildScope(TypePosition.response, model.models);
    return [
      ...declaringMethods.flatMap((method) =>
        this.buildResponseDeclarations(method, responseScope),
      ),
      ...declaringMethods.flatMap((method) => this.buildParamsDeclarations(method, requestScope)),
      ...this.buildPageAliasDeclarations(declaringMethods, model),
    ];
  }

  /**
   * Lists the types a resource's websocket method needs declared: its two event unions, then its
   * handshake query when it has one.
   *
   * @param location - a written resource.
   * @param model - the SDK model, whose casing names the types.
   * @returns the types in declaration order; none when the resource has no written websocket
   *   method.
   */
  listWebSocketTypes(location: IResourceLocation, model: ISdkModel): IWebSocketType[] {
    const method = findWrittenWebSocketMethod(location.resource);
    if (method === null) {
      return [];
    }
    const { clientEventTypeName, serverEventTypeName, queryTypeName } =
      this.typeScriptNamingService.toWebSocketNames(location.className, method, model.casing);
    const { configKeyPath } = method;
    return [
      {
        name: clientEventTypeName,
        type: method.clientEvent,
        position: TypePosition.request,
        configKeyPath,
      },
      {
        name: serverEventTypeName,
        type: method.serverEvent,
        position: TypePosition.response,
        configKeyPath,
      },
      ...(method.query === null || queryTypeName === null
        ? []
        : [
            {
              name: queryTypeName,
              type: method.query,
              position: TypePosition.request,
              configKeyPath,
            },
          ]),
    ];
  }

  /**
   * Declares a resource's websocket types, each with its nested types, as a response type is
   * declared: an interface for a plain object, else a type alias.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the declarations; none when the resource has no written websocket method.
   */
  buildWebSocketTypeDeclarations(
    location: IResourceLocation,
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    return this.listWebSocketTypes(location, model).flatMap(({ name, type, position }) => {
      const scope = this.typePositionService.buildScope(position, model.models);
      return [
        this.typeDeclarationService.buildResponseDeclaration(name, type, scope),
        ...this.typeDeclarationService.buildNestedNamespaces(
          name,
          this.typeDeclarationService.toResponseHolders(type, null),
          scope,
        ),
      ];
    });
  }

  /**
   * Lists the declared models a resource's websocket types use.
   *
   * @param location - a written resource.
   * @param model - the SDK model.
   * @returns the model names, with repeats, in use order.
   */
  listWebSocketModelNames(location: IResourceLocation, model: ISdkModel): string[] {
    return this.listWebSocketTypes(location, model).flatMap(({ type, position }) =>
      this.typePositionService.listModelNames(
        type,
        this.typePositionService.buildScope(position, model.models),
      ),
    );
  }

  /**
   * Declares each page alias the methods need (F13): `export type CardsPage = CursorPage<Card>`
   * for a paginated method whose item is a declared model and whose alias name is free.
   *
   * @param declaringMethods - the methods that declare types.
   * @param model - the SDK model, whose casing names the alias and the page class.
   * @returns one declaration per alias name, in method order.
   */
  private buildPageAliasDeclarations(
    declaringMethods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    const scope = this.typePositionService.buildScope(TypePosition.response, model.models);
    const declarations = new Map<string, ITypeScriptDeclaration>();
    for (const { pagination } of declaringMethods) {
      if (
        pagination?.hasPageAlias !== true ||
        pagination.itemType.kind !== TypeReferenceKind.model
      ) {
        continue;
      }
      const name = this.typeScriptNamingService.toPageAliasName(
        pagination.itemType.name,
        model.casing,
      );
      const pageClass = this.typeScriptNamingService.toPascalCase(
        pagination.schemeName,
        model.casing,
      );
      declarations.set(name, {
        kind: TypeScriptDeclarationKind.typeAlias,
        name,
        isExported: true,
        docComment: null,
        heritage: null,
        members: [],
        initializer: `${pageClass}<${this.typeDeclarationService.renderType(pagination.itemType, scope)}>`,
      });
    }
    return [...declarations.values()];
  }

  /**
   * Lists every model a file uses: in the models it declares, and its methods' responses and params.
   *
   * @param ownModelsPath - the resource path whose models the file declares, or `null` for none.
   * @param methods - the file's written methods.
   * @param model - the SDK model.
   * @returns the model names, with repeats, in use order. A params type uses a model with a params
   *   model as that params model; a response uses the model itself.
   */
  listUsedModelNames(
    ownModelsPath: readonly string[] | null,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): string[] {
    const requestScope = this.typePositionService.buildScope(TypePosition.request, model.models);
    const responseScope = this.typePositionService.buildScope(TypePosition.response, model.models);
    return [
      ...(ownModelsPath === null
        ? []
        : this.resourceLayoutService
            .listWrittenModels(ownModelsPath, model)
            .flatMap((definition) => this.listDefinitionModelNames(definition, model))),
      ...methods.flatMap((method) => [
        ...(method.responseType === null
          ? []
          : this.typePositionService.listModelNames(method.responseType, responseScope)),
        ...this.typePositionService
          .resolveComposedModels(method.paramsComposedModels, requestScope)
          .map(({ name }) => name),
        ...method.parameters.flatMap((parameter) =>
          this.typePositionService.listModelNames(parameter.type, requestScope),
        ),
      ]),
    ];
  }

  /**
   * Lists each model TypeScript leaves out (skip, only or an x-stainless skip) that a written type
   * uses, which would otherwise name a type that does not exist; writing it inline instead is not
   * supported yet.
   *
   * @param locations - every written resource.
   * @param model - the SDK model.
   * @returns one shape per such model, in the order its first use comes.
   */
  listExcludedModelShapes(
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): IUnwritableShape[] {
    const { resourceLayoutService } = this;
    const methods = [
      ...locations.flatMap(({ resource }) =>
        resourceLayoutService.listWrittenMethods(resource.methods),
      ),
      ...resourceLayoutService.listWrittenMethods(model.client.methods),
    ];
    const usedNames = [
      ...model.models
        .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
        .flatMap((definition) => this.listDefinitionModelNames(definition, model)),
      ...this.listUsedModelNames(null, methods, model),
      ...locations.flatMap((location) => this.listWebSocketModelNames(location, model)),
    ];
    return model.models
      .filter(
        ({ name, excludedTargets }) =>
          excludedTargets.includes(typescriptTarget) && usedNames.includes(name),
      )
      .sort((first, second) => usedNames.indexOf(first.name) - usedNames.indexOf(second.name))
      .map(({ name, specPointer }) =>
        toUnwritableShape(
          UnwritableShapeKind.excludedModelUsed,
          specPointer,
          `model ${name}: it is excluded from typescript (skip, only or an x-stainless skip) but a written type uses it`,
        ),
      );
  }

  /**
   * Lists the models one model's declaration uses: the model it aliases, the models it composes, its
   * fields' types, or the type it is a type alias of.
   *
   * @param definition - the model.
   * @param model - the SDK model; a declared model is written as its spec authors it.
   * @returns the model names, with repeats.
   */
  listDefinitionModelNames(definition: IModelDefinition, model: ISdkModel): string[] {
    const responseScope = this.typePositionService.buildScope(TypePosition.response, model.models);
    return [
      ...(definition.aliasOf === null ? [] : [definition.aliasOf]),
      ...definition.composedModels.map(({ name }) => name),
      ...this.typePositionService.listInheritedPropertyModelNames(definition, responseScope),
      ...definition.unmergedTypes.flatMap((type) =>
        this.typePositionService.listModelNames(type, responseScope),
      ),
      ...definition.properties.flatMap((property) =>
        this.typePositionService.listModelNames(property.type, responseScope),
      ),
      ...(definition.additionalProperties === null
        ? []
        : this.typePositionService.listModelNames(definition.additionalProperties, responseScope)),
      ...(definition.nonObjectType === null
        ? []
        : this.typePositionService.listModelNames(definition.nonObjectType, responseScope)),
    ];
  }

  /**
   * Picks the methods that declare types: the first written one of each method and its aliases,
   * which share the same types.
   */
  private listDeclaringMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return methods.filter(
      (method, index) =>
        methods.findIndex(
          (earlier) => (earlier.aliasOf ?? earlier.name) === (method.aliasOf ?? method.name),
        ) === index,
    );
  }

  /** Declares a method's response type when it has an inferred name, written in a response scope. */
  private buildResponseDeclarations(
    { responseTypeName, responseType }: IMethodModel,
    responseScope: ITypeScope,
  ): ITypeScriptDeclaration[] {
    if (responseTypeName === null || responseType === null) {
      return [];
    }
    return [
      this.typeDeclarationService.buildResponseDeclaration(
        responseTypeName,
        responseType,
        responseScope,
      ),
      ...this.typeDeclarationService.buildNestedNamespaces(
        responseTypeName,
        this.typeDeclarationService.toResponseHolders(responseType, null),
        responseScope,
      ),
    ];
  }

  /** Declares a method's params type when it has one, written in a request scope. */
  private buildParamsDeclarations(
    { paramsTypeName, parameters, paramsComposedModels }: IMethodModel,
    requestScope: ITypeScope,
  ): ITypeScriptDeclaration[] {
    if (paramsTypeName === null) {
      return [];
    }
    const fields = parameters.filter(isParamsField);
    return [
      this.typeDeclarationService.buildParamsDeclaration(
        paramsTypeName,
        fields,
        paramsComposedModels,
        requestScope,
      ),
      ...this.typeDeclarationService.buildNestedNamespaces(
        paramsTypeName,
        this.typeDeclarationService.toParamsProperties(fields),
        requestScope,
      ),
    ];
  }
}
