import {
  type IMethodModel,
  type IModelDefinition,
  type ISdkModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import type { IUnwritableShapeFinderParts } from '../interfaces/i-unwritable-shape-finder-parts.js';

/**
 * Finds every shape of the SDK model the TypeScript writer cannot write yet, before anything is
 * written, so core reports each as `Unsupported/NotYetWritten` in `lint` and `build` alike and does
 * not build the target (design §3C, G22, G47-I5).
 *
 * @remarks
 * Walks exactly what `TypeScriptWriter.write` writes: the package, the client, the resource layout,
 * every written method with its parameter and response types, every written model, the models
 * those types use, and the README examples. Each check lives beside the code that writes the
 * shape (`list…Shapes` on the client, layout, method and type writers), so writing and refusing
 * read one rule.
 */
export class UnwritableShapeFinderService {
  /**
   * @param parts - the writers whose checks the finder runs.
   */
  constructor(private readonly parts: IUnwritableShapeFinderParts) {}

  /**
   * Lists every unwritable shape of a model.
   *
   * @param model - the SDK model.
   * @returns the shapes in model order: the package, the client, the layout, each written method in
   *   layout order (the client's last), each written model, then the excluded models used; each
   *   once.
   */
  findUnwritableShapes(model: ISdkModel): IUnwritableShape[] {
    const { clientShapeService, resourceLayoutService } = this.parts;
    const locations = resourceLayoutService.listWrittenResources(model);
    const definitions = new Map(model.models.map((definition) => [definition.name, definition]));
    const methodShapes = [
      ...locations.flatMap(({ names, resource }) =>
        resourceLayoutService
          .listWrittenMethods(resource.methods)
          .flatMap((method) => this.listMethodShapes(names.join('.'), method, definitions)),
      ),
      ...resourceLayoutService
        .listWrittenMethods(model.client.methods)
        .flatMap((method) => this.listMethodShapes('client', method, definitions)),
    ];
    const shapes = [
      ...this.listPackageShapes(model),
      ...clientShapeService.listClientShapes(model),
      ...resourceLayoutService.listLayoutShapes(locations, model),
      ...methodShapes,
      ...model.models
        .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
        .flatMap((definition) => this.listModelShapes(definition, definitions)),
      ...this.parts.resourceTypeDeclarationService.listExcludedModelShapes(locations, model),
    ];
    const seen = new Set<string>();
    return shapes.filter(({ kind, specPointer, description }) => {
      const key = `${kind} ${specPointer ?? ''} ${description}`;
      const isNew = !seen.has(key);
      seen.add(key);
      return isNew;
    });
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
   * types and its params type's nested types, then its response type's.
   */
  private listMethodShapes(
    ownerPath: string,
    method: IMethodModel,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IUnwritableShape[] {
    const { methodShapeService, typeShapeService, typeDeclarationService } = this.parts;
    const subject = `method ${ownerPath}.${method.name}`;
    const fields = method.parameters.filter(({ isPositional }) => !isPositional);
    return [
      ...methodShapeService.listMethodShapes(ownerPath, method),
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
          )),
      ...this.listResponseShapes(method, subject),
      ...this.listMethodConflictShapes(method, subject, definitions),
    ];
  }

  /**
   * Lists the properties two parts of a composition declare with different types, in a method's
   * params type (which also inherits the models its body composes), its positional parameters'
   * types and its response type.
   */
  private listMethodConflictShapes(
    method: IMethodModel,
    subject: string,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IUnwritableShape[] {
    const { typeDeclarationService, typeShapeService } = this.parts;
    const { specPointer, responseType, paramsTypeName, paramsComposedModels } = method;
    const fields = method.parameters.filter(({ isPositional }) => !isPositional);
    const paramsSource = {
      properties: typeDeclarationService.toParamsProperties(fields),
      composedModels: paramsComposedModels,
      unmergedTypes: [],
    };
    return [
      ...typeShapeService.listConflictShapes(
        `params type ${paramsTypeName ?? ''} of ${subject}`,
        paramsSource,
        definitions,
        specPointer,
      ),
      ...[
        ...method.parameters.filter(({ isPositional }) => isPositional).map(({ type }) => type),
        ...(responseType === null ? [] : [responseType]),
      ].flatMap((type) =>
        typeShapeService.listTypeConflictShapes(subject, type, definitions, specPointer),
      ),
    ];
  }

  /**
   * Lists what a method's response type cannot be written with: declared as an interface of its
   * properties under its inferred name when it is a plain object, else written in place, and the
   * nested types of an object either way, as `ResourceTypeDeclarationService` declares them.
   */
  private listResponseShapes(method: IMethodModel, subject: string): IUnwritableShape[] {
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
      ...typeShapeService.listObjectShapes(declared, responseType, true, specPointer),
      ...responseType.properties.flatMap((property) =>
        typeShapeService.listTypeShapes(property.type, declared, property.specPointer),
      ),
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
   * Lists what a written model cannot be written with: a params model link (F21), the legacy array
   * suffix (F21; UNCONFIRMED, D38: whether it renames a declared model is not documented, so any
   * written one is listed), a TypeScript naming override (F7), and, for a model that is no alias, a
   * schema that is another model or an empty object, what a type alias of an enum, constant,
   * primitive, array or union cannot hold, the parts an interface would drop, and its properties'
   * types.
   */
  private listModelShapes(
    definition: IModelDefinition,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IUnwritableShape[] {
    const subject = `model ${definition.name}`;
    const specPointer = definition.specPointer === '' ? null : definition.specPointer;
    const carried: Array<[UnwritableShapeKind, boolean, string]> = [
      [
        UnwritableShapeKind.paramsModel,
        definition.paramsModelName !== null,
        `param_model ${definition.paramsModelName ?? ''} needs conversion helpers`,
      ],
      [
        UnwritableShapeKind.arraySuffix,
        definition.hasArraySuffix,
        'x-stainless-typescript-use-array-suffix',
      ],
      [
        UnwritableShapeKind.namingOverride,
        definition.namingOverrides.some(({ target }) => target === typescriptTarget),
        'an x-stainless-naming override for typescript',
      ],
    ];
    return [
      ...carried.flatMap(([kind, isPresent, reason]) =>
        isPresent ? [toUnwritableShape(kind, specPointer, `${subject}: ${reason}`)] : [],
      ),
      ...(definition.aliasOf === null
        ? this.listModelBodyShapes(definition, subject, specPointer, definitions)
        : []),
    ];
  }

  /**
   * Lists what a model's interface cannot hold, what its type alias cannot hold when its schema is
   * an enum, constant, primitive, array or union, or a model whose schema is none of them.
   */
  private listModelBodyShapes(
    definition: IModelDefinition,
    subject: string,
    specPointer: string | null,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IUnwritableShape[] {
    const { typeShapeService, typeDeclarationService } = this.parts;
    const { nonObjectType } = definition;
    if (nonObjectType !== null && typeDeclarationService.isTypeAliasType(nonObjectType)) {
      return [
        ...typeShapeService.listTypeShapes(nonObjectType, subject, specPointer),
        ...typeShapeService.listNestedShapes(definition.name, [
          { type: nonObjectType, specPointer },
        ]),
        ...typeShapeService.listNestingShapes(subject, [nonObjectType], specPointer),
        ...typeShapeService.listTypeConflictShapes(
          subject,
          nonObjectType,
          definitions,
          specPointer,
        ),
      ];
    }
    if (nonObjectType !== null) {
      return [
        nonObjectType.kind === TypeReferenceKind.object
          ? toUnwritableShape(
              UnwritableShapeKind.emptyObject,
              specPointer,
              `${subject}: an x-stainless-empty-object model`,
            )
          : toUnwritableShape(
              UnwritableShapeKind.nonObjectModel,
              specPointer,
              `${subject}: a declared model whose schema is a ${nonObjectType.kind}, not an object or a type alias`,
            ),
      ];
    }
    return this.listObjectModelShapes(definition, subject, specPointer, definitions);
  }

  /**
   * Lists what an object model's interface, or its intersection when it composes models, cannot
   * hold: extra properties, a property its parts declare with different types, its properties'
   * types, its nested types and how deep they nest.
   */
  private listObjectModelShapes(
    definition: IModelDefinition,
    subject: string,
    specPointer: string | null,
    definitions: ReadonlyMap<string, IModelDefinition>,
  ): IUnwritableShape[] {
    const { typeShapeService } = this.parts;
    return [
      // A model with an empty-object schema has it as its nonObjectType, listed above.
      ...typeShapeService.listObjectShapes(
        subject,
        { ...definition, isEmptyObject: false },
        true,
        specPointer,
      ),
      ...typeShapeService.listConflictShapes(subject, definition, definitions, specPointer),
      ...definition.properties.flatMap((property) =>
        typeShapeService.listTypeShapes(property.type, subject, property.specPointer),
      ),
      ...definition.unmergedTypes.flatMap((type) =>
        typeShapeService.listTypeShapes(type, subject, specPointer),
      ),
      ...typeShapeService.listNestedShapes(definition.name, [
        ...definition.properties,
        ...definition.unmergedTypes.map((type) => ({ type, specPointer })),
      ]),
      ...typeShapeService.listNestingShapes(
        subject,
        definition.properties.map(({ type }) => type),
        specPointer,
      ),
    ];
  }
}
