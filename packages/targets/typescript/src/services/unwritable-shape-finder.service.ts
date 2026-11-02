import {
  type IMethodModel,
  type IModelDefinition,
  type IReadmeExampleModel,
  type IResourceModel,
  type ISdkModel,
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
 * read one rule. An enum is not listed: it keeps M0's primitive output until F21's literal unions
 * (M1b), the one recorded exception to the writer rule.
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
   *   layout order (the client's last), each written model, the excluded models used, then the
   *   README examples; each once.
   */
  findUnwritableShapes(model: ISdkModel): IUnwritableShape[] {
    const { clientClassService, resourceLayoutService } = this.parts;
    const locations = resourceLayoutService.listWrittenResources(model);
    const methodShapes = [
      ...locations.flatMap(({ names, resource }) =>
        resourceLayoutService
          .listWrittenMethods(resource.methods)
          .flatMap((method) => this.listMethodShapes(names.join('.'), method)),
      ),
      ...resourceLayoutService
        .listWrittenMethods(model.client.methods)
        .flatMap((method) => this.listMethodShapes('client', method)),
    ];
    const shapes = [
      ...this.listPackageShapes(model),
      ...clientClassService.listClientShapes(model),
      ...resourceLayoutService.listLayoutShapes(locations, model),
      ...methodShapes,
      ...model.models
        .filter(({ excludedTargets }) => !excludedTargets.includes(typescriptTarget))
        .flatMap((definition) => this.listModelShapes(definition)),
      ...this.parts.resourceTypeDeclarationService.listExcludedModelShapes(locations, model),
      ...model.readmeExamples.flatMap((example) => this.listReadmeExampleShapes(example, model)),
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
  private listMethodShapes(ownerPath: string, method: IMethodModel): IUnwritableShape[] {
    const { resourceMethodService, typeDeclarationService } = this.parts;
    const subject = `method ${ownerPath}.${method.name}`;
    const fields = method.parameters.filter(({ isPositional }) => !isPositional);
    return [
      ...resourceMethodService.listMethodShapes(ownerPath, method),
      ...method.parameters.flatMap(({ type, wireName, specPointer }) =>
        typeDeclarationService.listTypeShapes(
          type,
          `parameter ${wireName} of ${subject}`,
          specPointer,
        ),
      ),
      ...(method.paramsTypeName === null
        ? []
        : typeDeclarationService.listNestedShapes(
            method.paramsTypeName,
            typeDeclarationService.toParamsProperties(fields),
          )),
      ...this.listResponseShapes(method, subject),
    ];
  }

  /**
   * Lists what a method's response type cannot be written with: declared as an interface of its
   * properties under its inferred name when it is a plain object, else written in place, and the
   * nested types of an object either way, as `ResourceTypeDeclarationService` declares them.
   */
  private listResponseShapes(method: IMethodModel, subject: string): IUnwritableShape[] {
    const { typeDeclarationService } = this.parts;
    const { responseType, responseTypeName, specPointer } = method;
    if (responseType === null) {
      return [];
    }
    const nestedShapes =
      responseTypeName !== null && responseType.kind === TypeReferenceKind.object
        ? typeDeclarationService.listNestedShapes(responseTypeName, responseType.properties)
        : [];
    if (responseTypeName === null || !typeDeclarationService.isInterfaceResponse(responseType)) {
      return [
        ...typeDeclarationService.listTypeShapes(
          responseType,
          `the response of ${subject}`,
          specPointer,
        ),
        ...nestedShapes,
      ];
    }
    const declared = `response type ${responseTypeName}`;
    return [
      ...typeDeclarationService.listObjectShapes(declared, responseType, true, specPointer),
      ...responseType.properties.flatMap((property) =>
        typeDeclarationService.listTypeShapes(property.type, declared, property.specPointer),
      ),
      ...nestedShapes,
    ];
  }

  /**
   * Lists what a written model cannot be written with: a params model link (F21), the legacy array
   * suffix (F21; UNCONFIRMED, D38: whether it renames a declared model is not documented, so any
   * written one is listed), a TypeScript naming override (F7), and, for a model that is no alias, a
   * schema that is not an object, the parts an interface would drop, and its properties' types.
   */
  private listModelShapes(definition: IModelDefinition): IUnwritableShape[] {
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
        ? this.listModelBodyShapes(definition, subject, specPointer)
        : []),
    ];
  }

  /** Lists what a model's interface cannot hold, or a model that is not an object at all. */
  private listModelBodyShapes(
    definition: IModelDefinition,
    subject: string,
    specPointer: string | null,
  ): IUnwritableShape[] {
    const { typeDeclarationService } = this.parts;
    const { nonObjectType } = definition;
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
              `${subject}: a declared model whose schema is a ${nonObjectType.kind}, not an object`,
            ),
      ];
    }
    return [
      // A model with an empty-object schema has it as its nonObjectType, listed above.
      ...typeDeclarationService.listObjectShapes(
        subject,
        { ...definition, isEmptyObject: false },
        true,
        specPointer,
      ),
      ...definition.properties.flatMap((property) =>
        typeDeclarationService.listTypeShapes(property.type, subject, property.specPointer),
      ),
      ...typeDeclarationService.listNestedShapes(definition.name, definition.properties),
    ];
  }

  /**
   * Lists a README example that calls a method TypeScript leaves out, or one on a resource it
   * leaves out, which the README would otherwise call although the SDK does not have it.
   */
  private listReadmeExampleShapes(
    example: IReadmeExampleModel,
    model: ISdkModel,
  ): IUnwritableShape[] {
    const path = this.findExampleResources(example, model);
    const methods = path.at(-1)?.methods ?? model.client.methods;
    const method = methods.find(({ name }) => name === example.methodName);
    const isWritten = [...path, ...(method === undefined ? [] : [method])].every(
      ({ excludedTargets }) => !excludedTargets.includes(typescriptTarget),
    );
    const callee = [...example.resourcePath, example.methodName].join('.');
    return isWritten
      ? []
      : [
          toUnwritableShape(
            UnwritableShapeKind.readmeExampleMethodExcluded,
            method?.specPointer ?? null,
            `README example ${example.name}: it calls ${callee}, which typescript leaves out`,
          ),
        ];
  }

  /** Finds the resources a README example's path names, from the top, as far as they exist. */
  private findExampleResources(example: IReadmeExampleModel, model: ISdkModel): IResourceModel[] {
    const path: IResourceModel[] = [];
    for (const name of example.resourcePath) {
      const siblings = path.at(-1)?.subresources ?? model.resources;
      const resource = siblings.find((candidate) => candidate.name === name);
      if (resource !== undefined) {
        path.push(resource);
      }
    }
    return path;
  }
}
