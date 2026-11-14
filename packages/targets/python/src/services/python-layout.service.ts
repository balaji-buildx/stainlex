import {
  type ICasingModel,
  type IMethodModel,
  type IModelDefinition,
  type IResourceModel,
  type ISdkModel,
  sharedResourceName,
} from '@stainlex/sdk-model';
import { type IWrittenResource, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import { isWebhookResource } from '../constants/webhook-method.constant.js';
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
   * @returns the resources not excluded from Python and not webhooks resources, in config order.
   */
  listWrittenResources(model: ISdkModel): IWrittenResource[] {
    return this.locateResources(model, (resource) => !isWebhookResource(resource));
  }

  /**
   * Lists the top-level webhooks resources (F17): those with a written webhook-unwrap method and no
   * written HTTP method, which have a module of their own and no raw or streaming wrapper classes
   * (`L _client.py:84,430-433@a345491`).
   *
   * @param model - the SDK model.
   * @returns the webhooks resources not excluded from Python, in config order.
   */
  listWebhookResources(model: ISdkModel): IWrittenResource[] {
    return this.locateResources(model, isWebhookResource);
  }

  /** Locates the top-level resources Python does not exclude that the filter keeps. */
  private locateResources(
    model: ISdkModel,
    isKept: (resource: IResourceModel) => boolean,
  ): IWrittenResource[] {
    const packageName = this.requirePackageName(model);
    return model.resources
      .filter((resource) => !resource.excludedTargets.includes(pythonTarget) && isKept(resource))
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
   * Names the module a declared model is written in: `types/<snake_case>`, or
   * `types/shared/<snake_case>` for a model of `$shared` (`O types/shared/references.py@b90fe1f`;
   * python-output-observed-v1.md, topic 1).
   *
   * @param definition - the model.
   * @returns the module's dotted path from the package root, as segments.
   * @throws UnwritableSdkModelException for a model of a sub-resource, whose nested `types/`
   *   directory the writer does not write yet.
   */
  toModelModulePath(definition: IModelDefinition): string[] {
    const moduleName = this.pythonNamingService.toModuleName(definition.name);
    const [resourceName, ...subresourceNames] = definition.resourcePath;
    if (subresourceNames.length > 0) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        `model ${definition.name}`,
        'a model declared by a sub-resource',
      );
    }
    return resourceName === sharedResourceName
      ? ['types', 'shared', moduleName]
      : ['types', moduleName];
  }

  /**
   * Names the module a declared model's params twin is written in: the model's module and `_param`
   * (`A types/text_block_param.py@40155da`, beside `types/text_block.py`).
   *
   * @param definition - the model.
   * @returns the module's dotted path from the package root, as segments.
   * @throws UnwritableSdkModelException for a `$shared` model: none of A, I or O has a shared
   *   request model, so where its twin goes is UNCONFIRMED (task 409 review I2).
   */
  toParamTwinModulePath(definition: IModelDefinition): string[] {
    if (definition.resourcePath[0] === sharedResourceName) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        `model ${definition.name}`,
        'the params twin of a $shared model',
      );
    }
    const modulePath = this.toModelModulePath(definition);
    return [...modulePath.slice(0, -1), `${modulePath.at(-1) ?? ''}_param`];
  }

  /**
   * Names the module a method's params type is written in: `types/<snake_case of the type>`
   * (`O types/arrival_and_departure_retrieve_params.py@b90fe1f`).
   *
   * @param paramsTypeName - the method's params type name, such as `CardListParams`.
   * @returns the module's dotted path from the package root, as segments.
   */
  toMethodParamsModulePath(paramsTypeName: string): string[] {
    return ['types', this.pythonNamingService.toModuleName(paramsTypeName)];
  }

  /**
   * Names the module a method's response alias is written in: `types/<snake_case of the alias>`
   * (`H types/workspace_search_response.py@9be4f05`, task 436).
   *
   * @param responseTypeName - the method's inferred response type name, such as `CardListResponse`.
   * @returns the module's dotted path from the package root, as segments.
   */
  toMethodResponseModulePath(responseTypeName: string): string[] {
    return ['types', this.pythonNamingService.toModuleName(responseTypeName)];
  }

  /**
   * Names the file of a package module.
   *
   * @param model - the SDK model.
   * @param modulePath - the module's dotted path from the package root, as segments.
   * @returns `src/<package_name>/<segments>.py`.
   */
  toModuleFilePath(model: ISdkModel, modulePath: readonly string[]): string {
    return `src/${this.requirePackageName(model)}/${modulePath.join('/')}.py`;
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
