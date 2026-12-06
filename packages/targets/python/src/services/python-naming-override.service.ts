import type { ISdkModel } from '@stainlex/sdk-model';
import { type ModelRenameService, typeNameCategory } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Honours the `python` `type_name` of `x-stainless-naming` on a declared model (F7, F8): the writer
 * writes a copy of the SDK model with each such model renamed, as the TypeScript writer does
 * (`ModelRenameService` renames; this service says to what).
 *
 * @remarks
 * - A declared model's `python` `type_name` is its Python class name, and so its module
 *   (`raw_content_block_start_event.py`), its params twin (`<Name>Param`) and its `types/__init__`
 *   export follow it, because each is derived from the model's name (`A types/__init__.py:143`,
 *   `A types/raw_content_block_start_event.py:42@40155da` show the class, module and export of one
 *   name). That the config's `type_name`, rather than another key, is what gives A its names is
 *   UNCONFIRMED: A's spec carries only `go` `model_name` entries on those models, and A's
 *   `stainless.yml` is not in the cache.
 * - A `type_name` is PascalCased with the SDK's casing, as every Python type name is (ruling M76,
 *   "config wins", UNCONFIRMED, as for TypeScript).
 * - `PythonModelShapeFinder` refuses the renames the writer cannot write: another `python` category,
 *   a name that is no class identifier, or one that clashes (`toNamingOverrideRefusals`).
 */
export class PythonNamingOverrideService {
  /**
   * @param pythonNamingService - cases a `type_name` with the SDK's casing, and respells a type
   *   name as Python writes it.
   * @param modelRenameService - renames the models everywhere they are named, and respells every
   *   type name.
   */
  constructor(
    private readonly pythonNamingService: PythonNamingService,
    private readonly modelRenameService: ModelRenameService,
  ) {}

  /**
   * Renames each declared model that has a `python` `type_name`, everywhere it is named, then
   * respells every type name the SDK model holds as Python writes it: each `Id` or `Ids` word after
   * another word as `ID` or `IDs` (`PythonNamingService.respellIdWords`, 481-T), the inferred
   * names of methods and nested objects included (`RouteIDsForAgencyListResponse`,
   * `O types/route_ids_for_agency_list_response.py:22@b90fe1f`).
   *
   * @remarks
   * The TypeScript writer keeps the SDK model's spelling (`RouteIdsForAgencyListResponse`): only
   * Python respells, so TypeScript's output does not move.
   *
   * @param model - the SDK model.
   * @returns the model the writer writes.
   */
  applyNamingOverrides(model: ISdkModel): ISdkModel {
    const renames = new Map(
      model.models.flatMap(({ name, namingOverrides }): Array<[string, string]> => {
        const override = namingOverrides.find(
          ({ target, category }) => target === pythonTarget && category === typeNameCategory,
        );
        if (override === undefined) {
          return [];
        }
        const typeName = this.pythonNamingService.toTypeName(override.name, model.casing);
        return typeName === name ? [] : [[name, typeName]];
      }),
    );
    return this.modelRenameService.respellTypeNames(
      this.modelRenameService.renameModels(model, renames),
      (typeName) => this.pythonNamingService.respellIdWords(typeName, model.casing),
    );
  }
}
