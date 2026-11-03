import { type IMethodModel, type IModelDefinition, type ISdkModel } from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IResourceLocation } from '../interfaces/i-resource-location.js';

import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { TypeDeclarationService } from './type-declaration.service.js';

/**
 * Declares the types a resource file (or `top-level.ts`) owns, and lists the models those types use:
 * the models a resource declares, and its methods' response and params types.
 *
 * @remarks
 * An alias method reuses its target's types, so the types of a method and its aliases are declared
 * once, by the first of them the file writes: the target, or an alias when the target is excluded
 * from TypeScript (F6, acceptance 3).
 */
export class ResourceTypeDeclarationService {
  /**
   * @param resourceLayoutService - lists the models TypeScript writes.
   * @param typeDeclarationService - declares each type and lists the models a type uses.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly typeDeclarationService: TypeDeclarationService,
  ) {}

  /**
   * Names the types a list of methods declares: each response type with an inferred name, then each
   * params type.
   *
   * @param methods - the written methods of one resource or of the client.
   * @returns the type names, in declaration order; one set per method and its aliases.
   */
  listMethodTypeNames(methods: readonly IMethodModel[]): string[] {
    const declaringMethods = this.listDeclaringMethods(methods);
    return [
      ...declaringMethods.flatMap(({ responseTypeName }) =>
        responseTypeName === null ? [] : [responseTypeName],
      ),
      ...declaringMethods.flatMap(({ paramsTypeName }) =>
        paramsTypeName === null ? [] : [paramsTypeName],
      ),
    ];
  }

  /**
   * Declares the models a resource name declares that TypeScript writes, each with its nested types.
   *
   * @param resourceName - the declaring resource's snake_case name.
   * @param model - the SDK model.
   * @returns the declarations, in the SDK model's order.
   */
  buildModelDeclarations(resourceName: string, model: ISdkModel): ITypeScriptDeclaration[] {
    const interfaceModelNames = this.typeDeclarationService.listInterfaceModelNames(model.models);
    return this.resourceLayoutService
      .listWrittenModels(resourceName, model)
      .flatMap((definition) => [
        this.typeDeclarationService.buildModelDeclaration(definition, interfaceModelNames),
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
        ),
      ]);
  }

  /**
   * Declares the methods' own types: every response type with an inferred name, then every params
   * type, each with its nested types.
   *
   * @param methods - the written methods of one resource or of the client.
   * @param model - the SDK model, whose interface models a params type may extend.
   * @returns the declarations; one set per method and its aliases.
   */
  buildMethodTypeDeclarations(
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): ITypeScriptDeclaration[] {
    const declaringMethods = this.listDeclaringMethods(methods);
    const interfaceModelNames = this.typeDeclarationService.listInterfaceModelNames(model.models);
    return [
      ...declaringMethods.flatMap((method) => this.buildResponseDeclarations(method)),
      ...declaringMethods.flatMap((method) =>
        this.buildParamsDeclarations(method, interfaceModelNames),
      ),
    ];
  }

  /**
   * Lists every model a file uses: in the models it declares, and its methods' responses and params.
   *
   * @param ownModelsName - the resource name whose models the file declares, or `null` for none.
   * @param methods - the file's written methods.
   * @param model - the SDK model.
   * @returns the model names, with repeats, in use order.
   */
  listUsedModelNames(
    ownModelsName: string | null,
    methods: readonly IMethodModel[],
    model: ISdkModel,
  ): string[] {
    return [
      ...(ownModelsName === null
        ? []
        : this.resourceLayoutService
            .listWrittenModels(ownModelsName, model)
            .flatMap((definition) => this.listDefinitionModelNames(definition))),
      ...methods.flatMap((method) => [
        ...(method.responseType === null
          ? []
          : this.typeDeclarationService.listModelNames(method.responseType)),
        ...method.paramsComposedModels.map(({ name }) => name),
        ...method.parameters.flatMap((parameter) =>
          this.typeDeclarationService.listModelNames(parameter.type),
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
        .flatMap((definition) => this.listDefinitionModelNames(definition)),
      ...this.listUsedModelNames(null, methods, model),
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
          specPointer === '' ? null : specPointer,
          `model ${name}: it is excluded from typescript (skip, only or an x-stainless skip) but a written type uses it`,
        ),
      );
  }

  /**
   * Lists the models one model's declaration uses: the model it aliases, the models it composes, its
   * fields' types, or the type it is a type alias of.
   *
   * @param definition - the model.
   * @returns the model names, with repeats.
   */
  listDefinitionModelNames(definition: IModelDefinition): string[] {
    return [
      ...(definition.aliasOf === null ? [] : [definition.aliasOf]),
      ...definition.composedModels.map(({ name }) => name),
      ...definition.unmergedTypes.flatMap((type) =>
        this.typeDeclarationService.listModelNames(type),
      ),
      ...definition.properties.flatMap((property) =>
        this.typeDeclarationService.listModelNames(property.type),
      ),
      ...(definition.nonObjectType === null
        ? []
        : this.typeDeclarationService.listModelNames(definition.nonObjectType)),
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

  /** Declares a method's response type when it has an inferred name. */
  private buildResponseDeclarations({
    responseTypeName,
    responseType,
  }: IMethodModel): ITypeScriptDeclaration[] {
    if (responseTypeName === null || responseType === null) {
      return [];
    }
    return [
      this.typeDeclarationService.buildResponseDeclaration(responseTypeName, responseType),
      ...this.typeDeclarationService.buildNestedNamespaces(
        responseTypeName,
        this.typeDeclarationService.toResponseHolders(responseType, null),
      ),
    ];
  }

  /** Declares a method's params type when it has one. */
  private buildParamsDeclarations(
    { paramsTypeName, parameters, paramsComposedModels }: IMethodModel,
    interfaceModelNames: ReadonlySet<string>,
  ): ITypeScriptDeclaration[] {
    if (paramsTypeName === null) {
      return [];
    }
    const fields = parameters.filter((parameter) => !parameter.isPositional);
    return [
      this.typeDeclarationService.buildParamsDeclaration(
        paramsTypeName,
        fields,
        paramsComposedModels,
        interfaceModelNames,
      ),
      ...this.typeDeclarationService.buildNestedNamespaces(
        paramsTypeName,
        this.typeDeclarationService.toParamsProperties(fields),
      ),
    ];
  }
}
