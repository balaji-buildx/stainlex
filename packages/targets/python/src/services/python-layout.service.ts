import type { ICasingModel, IMethodModel, IModelDefinition, ISdkModel } from '@stainlex/sdk-model';
import { type IWrittenResource, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { toModuleName } from '../constants/python-identifier.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Says what the Python skeleton writes and where: the package, the resources, their methods and the
 * models.
 *
 * @remarks
 * The layout is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 1): `src/<package_name>/`, one module per resource under `resources/`, one snake_case module
 * per model under `types/`. A resource class carries the `Resource` suffix of the stock output
 * (`I resources/embeddings.py:27@12b6674`, same in O; part 2, topic 6).
 */
export class PythonLayoutService {
  /**
   * @param pythonNamingService - names a resource's class.
   */
  constructor(private readonly pythonNamingService: PythonNamingService) {}

  /**
   * The import package: `targets.python.package_name`.
   *
   * @param model - the SDK model.
   * @returns the package name.
   * @throws UnwritableSdkModelException, as an internal guard: the scope check refuses a model
   *   without one first.
   */
  requirePackageName(model: ISdkModel): string {
    const packageName = model.pythonTarget?.packageName;
    if (packageName === undefined) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        'the package',
        'targets.python.package_name is not set',
      );
    }
    return packageName;
  }

  /**
   * Lists the top-level resources the skeleton writes, with where each goes.
   *
   * @param model - the SDK model.
   * @returns the resources not excluded from Python, in config order.
   */
  listWrittenResources(model: ISdkModel): IWrittenResource[] {
    const packageName = this.requirePackageName(model);
    return model.resources
      .filter((resource) => !resource.excludedTargets.includes(pythonTarget))
      .map((resource) => ({
        resource,
        names: [resource.name],
        className: this.toResourceClassName(resource.name, model.casing),
        propertyPath: [resource.name],
        filePath: `src/${packageName}/resources/${resource.name}.py`,
      }));
  }

  /**
   * Lists the methods the skeleton writes.
   *
   * @param methods - a resource's methods.
   * @returns those not excluded from Python, in order.
   */
  listWrittenMethods(methods: readonly IMethodModel[]): IMethodModel[] {
    return methods.filter((method) => !method.excludedTargets.includes(pythonTarget));
  }

  /**
   * Lists the declared models the skeleton writes.
   *
   * @param model - the SDK model.
   * @returns the models not excluded from Python, in model order.
   */
  listWrittenModels(model: ISdkModel): IModelDefinition[] {
    return model.models.filter((definition) => !definition.excludedTargets.includes(pythonTarget));
  }

  /**
   * Names the file a model is declared in, relative to the package.
   *
   * @param modelName - the model's PascalCase name.
   * @returns `types/<snake_case>.py`.
   */
  toModelFilePath(modelName: string): string {
    return `types/${toModuleName(modelName)}.py`;
  }

  /**
   * Names a resource's class: its PascalCase name and `Resource`.
   *
   * @param resourceName - the resource's snake_case config name.
   * @param casing - the SDK model's casing.
   * @returns the class name, such as `CardsResource`.
   */
  toResourceClassName(resourceName: string, casing: ICasingModel): string {
    return this.pythonNamingService.toResourceClassName(resourceName, casing);
  }
}
