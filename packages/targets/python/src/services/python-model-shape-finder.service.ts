import { type IModelDefinition, type ISdkModel, ModelWireUse } from '@stainlex/sdk-model';
import {
  type ITargetWarning,
  type IUnwritableShape,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { toNotYetWrittenShape } from '../constants/unwritable-shape-rules.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IShapeSubject } from '../interfaces/i-shape-subject.js';
import type { ModelFileService } from './model-file.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Finds the declared models the Python writer does not write, and raises `Python/NameNotAllowed` for
 * a model named after a keyword: the model half of `PythonUnwritableShapeFinder` (M5a task 417), kept
 * in a class of its own so the finder stays within the file budget (task 435).
 */
export class PythonModelShapeFinder {
  /**
   * @param modelFileService - writes each model and its params twin, and maps the written models.
   * @param pythonNamingService - names each model's module and finds a keyword name.
   */
  constructor(
    private readonly modelFileService: ModelFileService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Refuses the models the writer cannot write, a model named after a keyword
   * (`PythonNamingService.findNameNote`), and a model whose file another already takes.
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
    return models.flatMap((definition, index) => {
      const subject: IShapeSubject = {
        description: `model ${definition.name}`,
        specPointer: definition.specPointer,
        configKeyPath: null,
      };
      const firstIndex = models.findIndex(
        ({ name }) =>
          this.pythonNamingService.toModuleName(name) ===
          this.pythonNamingService.toModuleName(definition.name),
      );
      const reasons = this.findUnwritableReasons(definition, modelsByName);
      const nameNote = this.pythonNamingService.findNameNote(definition.name, null);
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
      ];
    });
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
        const note = this.pythonNamingService.findNameNote(name, specPointer);
        return note === null ? [] : [note];
      },
    );
  }
}
