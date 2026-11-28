import {
  type ICasingModel,
  type IModelDefinition,
  type ISdkModel,
  ModelWireUse,
  sharedResourceName,
} from '@stainlex/sdk-model';
import {
  type ITargetWarning,
  type IUnwritableShape,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { findResponseModuleTypeName } from '../constants/method-responses.constant.js';
import { toNotYetWrittenShape } from '../constants/unwritable-shape-rules.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import type { ITypesFileParts } from '../interfaces/i-types-file-parts.js';
import type { ITypesModuleOwner } from '../interfaces/i-types-module-owner.js';
import type { ModelFileService } from './model-file.service.js';

/**
 * Finds the declared models the Python writer does not write, and raises `Python/NameNotAllowed` for
 * a model named after a keyword: the model half of `PythonUnwritableShapeFinder` (M5a task 417), kept
 * in a class of its own so the finder stays within the file budget (task 435).
 */
export class PythonModelShapeFinder {
  /**
   * @param modelFileService - writes each model and its params twin, and maps the written models.
   * @param typesFileParts - its naming service names each model's module and finds a keyword
   *   name; its layout service lists the written methods, whose response aliases and classes take
   *   a module.
   */
  constructor(
    private readonly modelFileService: ModelFileService,
    private readonly typesFileParts: ITypesFileParts,
  ) {}

  /**
   * Refuses the models the writer cannot write, a model named after a keyword
   * (`PythonNamingService.findNameNote`), and a model whose file another model, a method's
   * response alias (task 436) or class (task 477), or params module already takes.
   *
   * @remarks
   * Each model is written, side by side as its `wireUse` asks, by `ModelFileService`; the reason of
   * any `UnwritableSdkModelException` becomes the shape, so what is refused is exactly what the
   * writer would throw on (task 409).
   *
   * @param model - the SDK model.
   * @remarks
   * The models are listed before they are keyed by name (`mapModelsByName` keeps one per name), so
   * two models a `python` `type_name` gives one name, or a rename onto a name another model has
   * (task 479), are refused through `a module name another model has`, not dropped. A model whose
   * module is a method's params module in the same `types/` package, by a `type_name` or by its
   * spec name (`<Resource><Method>Params` in `<...>_params.py`), is refused through
   * `a module name a method's params has`.
   * @returns the shapes, in model order, then those of a module beside a types package of its name
   *   (`findTypesPackageShapes`).
   */
  findShapes(model: ISdkModel): IUnwritableShape[] {
    const modelsByName = this.modelFileService.mapModelsByName(model);
    const models = this.typesFileParts.pythonLayoutService.listWrittenModels(model);
    const responseModuleNames = this.listResponseModuleNames(model);
    const paramsModulePaths = this.listParamsModulePaths(model);
    const modelShapes = models.flatMap((definition, index) => {
      const subject: IShapeSubject = {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      };
      const firstIndex = this.findFirstOfModule(models, definition, model.casing);
      const reasons = this.findUnwritableReasons(definition, modelsByName, model.casing);
      const nameNote = this.typesFileParts.pythonNamingService.findNameNote(definition.name, null);
      return [
        ...reasons.map((reason) => toNotYetWrittenShape(subject, reason)),
        ...(nameNote === null
          ? []
          : [
              toNotYetWrittenShape(subject, 'a Python keyword, whose renaming rule is UNCONFIRMED'),
            ]),
        ...(firstIndex === index
          ? []
          : [toNotYetWrittenShape(subject, 'a module name another model has')]),
        ...(this.isTakenByResponse(definition, responseModuleNames, model.casing)
          ? [toNotYetWrittenShape(subject, 'a module name a method response has')]
          : []),
        ...(this.isTakenByMethodParams(definition, paramsModulePaths, model.casing)
          ? [toNotYetWrittenShape(subject, "a module name a method's params has")]
          : []),
      ];
    });
    return [...modelShapes, ...this.findTypesPackageShapes(model, models)];
  }

  /**
   * Refuses each model or method one of whose `types/` modules is named like a package beside it:
   * `types/beta.py` beside `types/beta/`, which a sub-resource's types are written in (task 475),
   * would be shadowed by the package, so `from .beta import Beta` fails at import. None of A, I, O, L
   * or P has a module beside a package of its name (their whole `types/` trees, at their pins), so it
   * is refused, not laid out some other way (tasks 475 and 476 fix round 3, N-3). The packages are
   * the directories the modules themselves are written in, so only a package that is written counts.
   *
   * @param model - the SDK model.
   * @param models - the written models.
   * @returns one shape per model, then per method, in model then resource and method order.
   */
  private findTypesPackageShapes(
    model: ISdkModel,
    models: readonly IModelDefinition[],
  ): IUnwritableShape[] {
    const owners = [
      ...models.map((definition) => this.toModelModuleOwner(definition, model.casing)),
      ...this.listMethodModuleOwners(model),
    ];
    const packages = new Set(
      owners.flatMap(({ modulePaths }) =>
        modulePaths.flatMap((modulePath) =>
          modulePath.slice(2).map((_, depth) => modulePath.slice(0, depth + 2).join('.')),
        ),
      ),
    );
    return owners
      .filter(({ modulePaths }) =>
        modulePaths.some((modulePath) => packages.has(modulePath.join('.'))),
      )
      .map(({ subject }) =>
        toNotYetWrittenShape(
          subject,
          'a module named like the types package beside it, which no pinned Python SDK shows',
        ),
      );
  }

  /** A model's modules: its response form unless only requests use it, its params twin unless only responses do. */
  private toModelModuleOwner(
    definition: IModelDefinition,
    casing: ICasingModel,
  ): ITypesModuleOwner {
    const { pythonLayoutService } = this.typesFileParts;
    const isShared = definition.resourcePath[0] === sharedResourceName;
    return {
      subject: {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      },
      modulePaths: [
        ...(definition.wireUse === ModelWireUse.request
          ? []
          : [pythonLayoutService.toModelModulePath(definition, casing)]),
        ...(!pythonLayoutService.hasParamTwin(definition) || isShared
          ? []
          : [pythonLayoutService.toParamTwinModulePath(definition, casing)]),
      ],
    };
  }

  /**
   * Each written method's modules: its params module (`findParamsTypeName`, task 478) and its
   * response alias or class (`findResponseModuleTypeName`, task 477), when it has them.
   */
  private listMethodModuleOwners(model: ISdkModel): ITypesModuleOwner[] {
    const { pythonLayoutService } = this.typesFileParts;
    const modelsByName = pythonLayoutService.mapWrittenModels(model);
    return pythonLayoutService
      .listWrittenResources(model)
      .flatMap(({ resource, names, typesDirectory }) =>
        pythonLayoutService
          .listWrittenMethods(resource.methods)
          .filter(({ aliasOf }) => aliasOf === null)
          .map((method) => {
            const aliasName = findResponseModuleTypeName(method);
            const paramsTypeName = pythonLayoutService.findParamsTypeName(method, modelsByName);
            return {
              subject: {
                description: `method ${[...names, method.name].join('.')}`,
                specPointer: method.specPointer,
                configKeyPath: null,
              },
              modulePaths: [
                ...(paramsTypeName === null
                  ? []
                  : [
                      pythonLayoutService.toMethodParamsModulePath(
                        typesDirectory,
                        paramsTypeName,
                        model.casing,
                      ),
                    ]),
                ...(aliasName === null
                  ? []
                  : [
                      pythonLayoutService.toMethodResponseModulePath(
                        typesDirectory,
                        aliasName,
                        model.casing,
                      ),
                    ]),
              ],
            };
          }),
      );
  }

  /**
   * The module names of the written methods' response aliases and classes
   * (`findResponseModuleTypeName`); an alias method is refused, so it reserves none, as
   * `ModelFileService.buildResponseModules` writes none.
   */
  private listResponseModuleNames(model: ISdkModel): Set<string> {
    const { pythonLayoutService } = this.typesFileParts;
    return new Set(
      pythonLayoutService
        .listWrittenResources(model)
        .flatMap(({ resource }) => pythonLayoutService.listWrittenMethods(resource.methods))
        .filter(({ aliasOf }) => aliasOf === null)
        .flatMap((method) => findResponseModuleTypeName(method) ?? [])
        .map((name) => this.typesFileParts.pythonNamingService.toModuleName(name, model.casing)),
    );
  }

  /**
   * The dotted paths of the written methods' params modules (`findParamsTypeName`); an alias
   * method is refused, so it reserves none. A path, not a name: a params module only clashes with a
   * model written in its own `types/` package.
   */
  private listParamsModulePaths(model: ISdkModel): Set<string> {
    const { pythonLayoutService } = this.typesFileParts;
    const modelsByName = pythonLayoutService.mapWrittenModels(model);
    return new Set(
      pythonLayoutService.listWrittenResources(model).flatMap(({ resource, typesDirectory }) =>
        pythonLayoutService
          .listWrittenMethods(resource.methods)
          .filter(({ aliasOf }) => aliasOf === null)
          .flatMap((method) => {
            const paramsTypeName = pythonLayoutService.findParamsTypeName(method, modelsByName);
            return paramsTypeName === null
              ? []
              : pythonLayoutService
                  .toMethodParamsModulePath(typesDirectory, paramsTypeName, model.casing)
                  .join('.');
          }),
      ),
    );
  }

  /** Says whether a model's module is one a method's params are written in. */
  private isTakenByMethodParams(
    definition: IModelDefinition,
    paramsModulePaths: ReadonlySet<string>,
    casing: ICasingModel,
  ): boolean {
    return paramsModulePaths.has(
      this.typesFileParts.pythonLayoutService.toModelModulePath(definition, casing).join('.'),
    );
  }

  /** Says whether a model's module in `types/` is one a response alias or class is written in. */
  private isTakenByResponse(
    definition: IModelDefinition,
    responseModuleNames: ReadonlySet<string>,
    casing: ICasingModel,
  ): boolean {
    const { pythonNamingService } = this.typesFileParts;
    return (
      definition.resourcePath[0] !== sharedResourceName &&
      responseModuleNames.has(pythonNamingService.toModuleName(definition.name, casing))
    );
  }

  /**
   * Writes each side of a model the wire uses and collects why it cannot be written.
   *
   * @returns the distinct reasons, the response side's first; none when it is written. A side stops
   *   at its first refusal, so a model with several unwritable shapes reports one per side and run
   *   (the deleted rule list reported each).
   */
  private findUnwritableReasons(
    definition: IModelDefinition,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
    casing: ICasingModel,
  ): string[] {
    const sides = [
      ...(definition.wireUse === ModelWireUse.request ? [] : [PythonTypeSide.model]),
      ...(this.typesFileParts.pythonLayoutService.hasParamTwin(definition)
        ? [PythonTypeSide.params]
        : []),
    ];
    const reasons = sides.flatMap((side) => {
      try {
        this.modelFileService.buildModelModule(definition, modelsByName, casing, side);
        return [];
      } catch (error) {
        if (error instanceof UnwritableSdkModelException) {
          return [error.reason];
        }
        throw error;
      }
    });
    return [...new Set(reasons)];
  }

  /**
   * Lists the `Python/DuplicateDeclaration` Warnings (diagnostics catalogue: "Two Python types have
   * the same name") of the written models: one for each model whose module an earlier model already
   * has, beside its refusal `a module name another model has` (task 432-C). Core reports a Warning
   * only for a target with no refused shape (`TargetBuildService.reportUnwritableShapes`), so while
   * the refusal stands it is never shown.
   *
   * @param model - the SDK model.
   * @returns the Warnings, in model order.
   */
  listDuplicateDeclarationWarnings(model: ISdkModel): ITargetWarning[] {
    const models = this.typesFileParts.pythonLayoutService.listWrittenModels(model);
    return models.flatMap((definition) => {
      const first = models[this.findFirstOfModule(models, definition, model.casing)];
      return first === undefined || first === definition
        ? []
        : [
            {
              code: 'Python/DuplicateDeclaration',
              specPointer: definition.specPointer,
              description: `model ${definition.name}: model ${first.name} has the same Python name, so the model is not written`,
            },
          ];
    });
  }

  /** The index of the first written model whose module is a model's (its own when it is the first). */
  private findFirstOfModule(
    models: readonly IModelDefinition[],
    definition: IModelDefinition,
    casing: ICasingModel,
  ): number {
    const { pythonNamingService } = this.typesFileParts;
    const moduleName = pythonNamingService.toModuleName(definition.name, casing);
    return models.findIndex(
      ({ name }) => pythonNamingService.toModuleName(name, casing) === moduleName,
    );
  }

  /**
   * Lists the `Python/NameNotAllowed` Notes of the written models, each beside its model's refusal.
   *
   * @param model - the SDK model.
   * @returns the Notes, in model order.
   */
  listNameNotes(model: ISdkModel): ITargetWarning[] {
    return [...this.modelFileService.mapModelsByName(model).values()].flatMap(
      ({ name, specPointer }) => {
        const note = this.typesFileParts.pythonNamingService.findNameNote(name, specPointer);
        return note === null ? [] : [note];
      },
    );
  }
}
