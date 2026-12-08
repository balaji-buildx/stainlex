import type { ICasingModel, INamingOverrideModel, ISdkModel } from '@stainlex/sdk-model';
import { type ModelRenameService, typeNameCategory } from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Honours the `typescript` `type_name` of `x-stainless-naming` on a declared model (F7, F8): the
 * writer writes a copy of the SDK model with each such model renamed. `NamingOverrideShapeService`
 * lists every other TypeScript override, which the writer refuses.
 *
 * @remarks
 * - A declared model's `typescript` `type_name` is its TypeScript name. The rename reaches every use
 *   (model references, aliases, `param_model` links, compositions, union variants named for the
 *   model, and the namespace its nested types live in), because the writer writes a renamed copy
 *   of the SDK model. Other targets' entries are carried and change nothing here (D31).
 * - A `type_name` is PascalCased with the SDK's casing, as every type name is: `custom_casings` and
 *   the initialisms win over its spelling (`widget` is `Widget`, `api` is `API`, `acme` under
 *   `acme: {pascal: ACME}` is `ACME`). This is ruling M76, "config wins" (Q14), UNCONFIRMED: no
 *   source states the precedence. Within one word only the first letter is re-cased, so
 *   `iOSDevice` becomes `IOSDevice`; a type name never starts lower-case.
 * - It keeps one memo of the renamed copies, keyed by the SDK model, so `findUnwritableShapes` and
 *   `write` rename one model once. The copy is a pure function of the model.
 */
export class NamingOverrideService {
  private readonly renamedModels = new WeakMap<ISdkModel, ISdkModel>();

  /**
   * @param typeScriptNamingService - cases a `type_name` with the SDK's casing.
   * @param modelRenameService - renames the models everywhere they are named.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly modelRenameService: ModelRenameService,
  ) {}

  /**
   * Renames each declared model that has a `typescript` `type_name`, everywhere it is named.
   *
   * @param model - the SDK model.
   * @returns the model the writer writes: the same model when nothing is renamed.
   */
  applyTypeNameOverrides(model: ISdkModel): ISdkModel {
    const memo = this.renamedModels.get(model);
    if (memo !== undefined) {
      return memo;
    }
    const renames = new Map(
      model.models.flatMap(({ name, namingOverrides }): Array<[string, string]> => {
        const typeName = this.resolveTypeName(namingOverrides, model.casing);
        return typeName === null || typeName === name ? [] : [[name, typeName]];
      }),
    );
    const renamed = this.modelRenameService.renameModels(model, renames);
    this.renamedModels.set(model, renamed);
    return renamed;
  }

  /**
   * The TypeScript name a model's overrides give it, PascalCased with the SDK's casing, or `null`
   * when they give none.
   */
  private resolveTypeName(
    namingOverrides: readonly INamingOverrideModel[],
    casing: ICasingModel,
  ): string | null {
    const override = namingOverrides.find(
      ({ target, category }) => target === typescriptTarget && category === typeNameCategory,
    );
    return override === undefined
      ? null
      : this.typeScriptNamingService.toPascalCase(override.name, casing);
  }
}
