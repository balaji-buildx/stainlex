import {
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  isJsonMediaType,
  isParamsField,
  isPositionalArgument,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import {
  type ITargetInspection,
  type IUnwritableShape,
  UnwritableShapeKind,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { IUnwritableShapeFinderParts } from '../interfaces/i-unwritable-shape-finder-parts.js';

/**
 * Finds every shape of the SDK model the TypeScript writer cannot write yet, before anything is
 * written, so core reports each as `Unsupported/NotYetWritten` in `lint` and `build` alike and does
 * not build the target (design §3C, G22, G47-I5).
 *
 * @remarks
 * Walks exactly what `TypeScriptWriter.write` writes: the package, the client, the resource layout,
 * every written method with its parameter and response types, every written model, the models
 * those types use, and the README examples; and each written resource's websocket method, refused
 * whole until its writer lands (F14, M2b task 77). Each check lives beside the code that writes the
 * shape (`list…Shapes` on the client, layout, method and type writers), so writing and refusing
 * read one rule.
 */
export class UnwritableShapeFinderService {
  /**
   * @param parts - the writers whose checks the finder runs.
   */
  constructor(private readonly parts: IUnwritableShapeFinderParts) {}

  /**
   * Lists every unwritable shape of a model, and the Warnings its generated tests raise, in one pass
   * (D4 review I2).
   *
   * @param model - the SDK model.
   * @returns the shapes in model order: the package, the client, the layout, each written method in
   *   layout order (the client's last), each written model, then the excluded models used; each
   *   once. The warnings are the `Test/ValueOmitted` of each written method's tests, in the same
   *   method order, each once across methods, so a model reached by several warns once (T11, D4;
   *   review M1).
   */
  inspect(model: ISdkModel): ITargetInspection {
    const { clientShapeService, resourceLayoutService } = this.parts;
    const locations = resourceLayoutService.listWrittenResources(model);
    const responseScope = this.parts.typePositionService.buildScope(
      TypePosition.response,
      model.models,
    );
    const methods = this.flatMapWrittenMethods(model, (ownerPath, method) => [
      this.inspectMethod(ownerPath, method, model, responseScope),
    ]);
    const writtenModels = model.models.filter(
      ({ excludedTargets }) => !excludedTargets.includes(typescriptTarget),
    );
    const shapes = [
      ...this.listPackageShapes(model),
      ...clientShapeService.listClientShapes(model),
      ...resourceLayoutService.listLayoutShapes(locations, model),
      ...locations.flatMap(({ names, resource }) => this.listWebSocketShapes(names, resource)),
      ...methods.flatMap(({ shapes }) => shapes),
      ...writtenModels.flatMap((definition) => this.listModelShapes(definition, responseScope)),
      ...this.parts.namingOverrideShapeService.listClashShapes(model, writtenModels),
      ...this.parts.resourceTypeDeclarationService.listExcludedModelShapes(locations, model),
    ];
    return {
      shapes: this.keepFirst(shapes, ({ kind, specPointer, description }) =>
        [kind, specPointer ?? '', description].join(' '),
      ),
      warnings: this.keepFirst(
        methods.flatMap(({ warnings }) => warnings),
        ({ specPointer, description }) => `${specPointer ?? ''} ${description}`,
      ),
    };
  }

  /** Keeps the first of the items that share a key, in order (P3). */
  private keepFirst<TItem>(items: readonly TItem[], toKey: (item: TItem) => string): TItem[] {
    const seen = new Set<string>();
    return items.filter((item) => {
      const key = toKey(item);
      const isNew = !seen.has(key);
      seen.add(key);
      return isNew;
    });
  }

  /**
   * Runs `list` over each written method, the resources' in layout order and then the client's,
   * with the dotted resource path it is on, or `client`, and joins what it lists.
   */
  private flatMapWrittenMethods<TItem>(
    model: ISdkModel,
    list: (ownerPath: string, method: IMethodModel) => TItem[],
  ): TItem[] {
    const { resourceLayoutService } = this.parts;
    return [
      ...resourceLayoutService
        .listWrittenResources(model)
        .flatMap(({ names, resource }) =>
          resourceLayoutService
            .listWrittenMethods(resource.methods)
            .flatMap((method) => list(names.join('.'), method)),
        ),
      ...resourceLayoutService
        .listWrittenMethods(model.client.methods)
        .flatMap((method) => list('client', method)),
    ];
  }

  /**
   * Lists a written resource's websocket method, which the writer does not write until M2b task 77
   * (F14), unless the method is skipped for TypeScript.
   */
  private listWebSocketShapes(
    names: readonly string[],
    { webSocketMethod }: IResourceModel,
  ): IUnwritableShape[] {
    if (webSocketMethod === null || webSocketMethod.excludedTargets.includes(typescriptTarget)) {
      return [];
    }
    return [
      toUnwritableShape(
        UnwritableShapeKind.webSocketMethod,
        null,
        `websocket method ${[...names, webSocketMethod.name].join('.')}: the TypeScript WebSocket classes are not written yet`,
        webSocketMethod.configKeyPath,
      ),
    ];
  }

  /** Lists a missing package name, which the generated tests import (G47-I3). */
  private listPackageShapes(model: ISdkModel): IUnwritableShape[] {
    const hasPackage = model.targetPackages.some(({ target }) => target === typescriptTarget);
    return hasPackage
      ? []
      : [
          toUnwritableShape(
            UnwritableShapeKind.noPackageName,
            null,
            'the package: targets.typescript.package_name is not set',
          ),
        ];
  }

  /**
   * Lists what one written method cannot be written with: its own shapes, then its parameters'
   * types and its params type's nested types, then its response type's, then its tests'; and the
   * Warnings its tests raise. A method whose request body is not JSON is refused
   * (`nonJsonRequestBody`) on its own and response shapes alone: its parameters may hold a file
   * (F15), which is neither typed nor given a test value yet, so they are not inspected.
   */
  private inspectMethod(
    ownerPath: string,
    method: IMethodModel,
    model: ISdkModel,
    responseScope: ITypeScope,
  ): ITargetInspection {
    const { methodShapeService, typeShapeService, typeDeclarationService, typePositionService } =
      this.parts;
    const requestScope = typePositionService.changePosition(responseScope, TypePosition.request);
    const subject = `method ${ownerPath}.${method.name}`;
    if (method.requestMediaType !== null && !isJsonMediaType(method.requestMediaType)) {
      const shapes = [
        ...methodShapeService.listMethodShapes(ownerPath, method, model.casing, responseScope),
        ...this.listResponseShapes(method, subject, responseScope),
      ];
      return { shapes, warnings: [] };
    }
    const fields = method.parameters.filter(isParamsField);
    const tests = this.parts.endpointTestFileService.inspectTests(ownerPath, method, model);
    const shapes = [
      ...methodShapeService.listMethodShapes(ownerPath, method, model.casing, responseScope),
      ...typeShapeService.listNestingShapes(
        subject,
        method.parameters.map(({ type }) => type),
        method.specPointer,
      ),
      ...method.parameters.flatMap(({ type, wireName, specPointer }) =>
        typeShapeService.listTypeShapes(type, `parameter ${wireName} of ${subject}`, specPointer),
      ),
      ...(method.paramsTypeName === null
        ? []
        : typeShapeService.listNestedShapes(
            method.paramsTypeName,
            typeDeclarationService.toParamsProperties(fields),
            requestScope,
          )),
      ...this.listResponseShapes(method, subject, responseScope),
      ...this.listMethodConflictShapes(method, subject, requestScope),
      ...tests.shapes,
      ...this.parts.namingOverrideShapeService.listMethodShapes(subject, method),
    ];
    return { shapes, warnings: tests.warnings };
  }

  /**
   * Lists the properties two parts of a composition declare with different types, in a method's
   * params type (which also inherits the models its body composes), its positional parameters'
   * types, all written in the request scope, and its response type.
   */
  private listMethodConflictShapes(
    method: IMethodModel,
    subject: string,
    requestScope: ITypeScope,
  ): IUnwritableShape[] {
    const { typeDeclarationService, typeShapeService, typePositionService } = this.parts;
    const responseScope = typePositionService.changePosition(requestScope, TypePosition.response);
    const { specPointer, responseType, paramsTypeName, paramsComposedModels } = method;
    const fields = method.parameters.filter(isParamsField);
    const paramsSource = {
      properties: typeDeclarationService.toParamsProperties(fields),
      additionalProperties: null,
      isClosed: false,
      composedModels: paramsComposedModels,
      unmergedTypes: [],
      objectConstraints: null,
    };
    return [
      ...typeShapeService.listConflictShapes(
        `params type ${paramsTypeName ?? ''} of ${subject}`,
        paramsSource,
        requestScope,
        specPointer,
      ),
      ...method.parameters
        .filter(isPositionalArgument)
        .flatMap(({ type }) =>
          typeShapeService.listTypeConflictShapes(subject, type, requestScope, specPointer),
        ),
      ...(responseType === null
        ? []
        : typeShapeService.listTypeConflictShapes(
            subject,
            responseType,
            responseScope,
            specPointer,
          )),
    ];
  }

  /**
   * Lists what a method's response type cannot be written with: declared as an interface of its
   * properties under its inferred name when it is a plain object, else written in place, and the
   * nested types of an object either way, as `ResourceTypeDeclarationService` declares them.
   */
  private listResponseShapes(
    method: IMethodModel,
    subject: string,
    responseScope: ITypeScope,
  ): IUnwritableShape[] {
    const { typeDeclarationService, typeShapeService } = this.parts;
    const { responseType, responseTypeName, specPointer } = method;
    if (responseType === null) {
      return [];
    }
    const nestedShapes = [
      ...typeShapeService.listNestingShapes(
        `the response of ${subject}`,
        this.listResponseMemberTypes(responseType),
        specPointer,
      ),
      ...(responseTypeName === null
        ? []
        : typeShapeService.listNestedShapes(
            responseTypeName,
            typeDeclarationService.toResponseHolders(responseType, specPointer),
            responseScope,
          )),
    ];
    if (responseTypeName === null || !typeDeclarationService.isInterfaceResponse(responseType)) {
      return [
        ...typeShapeService.listTypeShapes(responseType, `the response of ${subject}`, specPointer),
        ...nestedShapes,
      ];
    }
    const declared = `response type ${responseTypeName}`;
    return [
      ...typeShapeService.listMemberTypeShapes(declared, responseType, specPointer),
      ...nestedShapes,
    ];
  }

  /**
   * Lists the types a response is made of, as its nesting is measured: an object's property types
   * and its extra-properties type (a map is written in place, its values nested inside it), or the
   * one type any other response is.
   */
  private listResponseMemberTypes(responseType: TypeReference): TypeReference[] {
    if (responseType.kind !== TypeReferenceKind.object) {
      return [responseType];
    }
    const { additionalProperties, properties } = responseType;
    const propertyTypes = properties.map(({ type }) => type);
    return additionalProperties === null ? propertyTypes : [...propertyTypes, additionalProperties];
  }

  /**
   * Lists what a written model cannot be written with: the TypeScript naming overrides TypeScript
   * refuses (F7), a type alias whose aliased models lead back to it, and, for a model that is no
   * config alias, what its type alias cannot hold, the parts an interface would drop, and its
   * properties' types.
   */
  private listModelShapes(definition: IModelDefinition, scope: ITypeScope): IUnwritableShape[] {
    const subject = `model ${definition.name}`;
    const { specPointer } = definition;
    return [
      ...this.parts.namingOverrideShapeService.listModelShapes(definition),
      ...this.parts.typeShapeService.listAliasCycleShapes(definition, subject, scope),
      ...(definition.aliasOf === null
        ? this.listModelBodyShapes(definition, subject, specPointer, scope)
        : []),
    ];
  }

  /**
   * Lists what a model's interface cannot hold, or what its type alias cannot hold when its schema
   * is an enum, constant, primitive, array, union or another model.
   */
  private listModelBodyShapes(
    definition: IModelDefinition,
    subject: string,
    specPointer: string | null,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    const { typeShapeService, typeDeclarationService } = this.parts;
    const { nonObjectType } = definition;
    if (nonObjectType !== null && typeDeclarationService.isTypeAliasType(nonObjectType)) {
      return [
        ...typeShapeService.listTypeShapes(nonObjectType, subject, specPointer),
        ...typeShapeService.listNestedShapes(
          definition.name,
          [{ type: nonObjectType, specPointer }],
          scope,
        ),
        ...typeShapeService.listNestingShapes(subject, [nonObjectType], specPointer),
        ...typeShapeService.listTypeConflictShapes(subject, nonObjectType, scope, specPointer),
      ];
    }
    return this.listObjectModelShapes(definition, subject, specPointer, scope);
  }

  /**
   * Lists what an object model's interface, or its intersection when it composes models, cannot
   * hold: a property its parts declare with different types, its properties'
   * types, its nested types and how deep they nest.
   */
  private listObjectModelShapes(
    definition: IModelDefinition,
    subject: string,
    specPointer: string | null,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    const { typeShapeService } = this.parts;
    return [
      ...typeShapeService.listConflictShapes(subject, definition, scope, specPointer),
      ...typeShapeService.listMemberTypeShapes(subject, definition, specPointer),
      ...definition.unmergedTypes.flatMap((type) =>
        typeShapeService.listTypeShapes(type, subject, specPointer),
      ),
      ...typeShapeService.listNestedShapes(
        definition.name,
        [
          ...definition.properties,
          ...definition.unmergedTypes.map((type) => ({ type, specPointer })),
        ],
        scope,
      ),
      ...typeShapeService.listNestingShapes(
        subject,
        definition.properties.map(({ type }) => type),
        specPointer,
      ),
    ];
  }
}
