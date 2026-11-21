import {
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
   * (`PythonNamingService.findNameNote`), and a model whose file another model or a method's
   * response alias (task 436) or class (task 477) already takes.
   *
   * @remarks
   * Each model is written, side by side as its `wireUse` asks, by `ModelFileService`; the reason of
   * any `UnwritableSdkModelException` becomes the shape, so what is refused is exactly what the
   * writer would throw on (task 409).
   *
   * @param model - the SDK model.
   * @returns the shapes, in model order.
   */
  findShapes(model: ISdkModel): IUnwritableShape[] {
    const modelsByName = this.modelFileService.mapModelsByName(model);
    const models = [...modelsByName.values()];
    const responseModuleNames = this.listResponseModuleNames(model);
    return models.flatMap((definition, index) => {
      const subject: IShapeSubject = {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      };
      const firstIndex = models.findIndex(
        ({ name }) =>
          this.typesFileParts.pythonNamingService.toModuleName(name) ===
          this.typesFileParts.pythonNamingService.toModuleName(definition.name),
      );
      const reasons = this.findUnwritableReasons(definition, modelsByName);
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
        ...(this.isTakenByResponse(definition, responseModuleNames)
          ? [toNotYetWrittenShape(subject, 'a module name a method response has')]
          : []),
      ];
    });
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
        .map((name) => this.typesFileParts.pythonNamingService.toModuleName(name)),
    );
  }

  /** Says whether a model's module in `types/` is one a response alias or class is written in. */
  private isTakenByResponse(
    definition: IModelDefinition,
    responseModuleNames: ReadonlySet<string>,
  ): boolean {
    return (
      definition.resourcePath[0] !== sharedResourceName &&
      responseModuleNames.has(this.typesFileParts.pythonNamingService.toModuleName(definition.name))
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
  ): string[] {
    const sides = [
      ...(definition.wireUse === ModelWireUse.request ? [] : [PythonTypeSide.model]),
      ...(definition.wireUse === ModelWireUse.response ? [] : [PythonTypeSide.params]),
    ];
    const reasons = sides.flatMap((side) => {
      try {
        this.modelFileService.buildModelModule(definition, modelsByName, side);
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
