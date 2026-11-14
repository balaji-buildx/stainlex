import { type IModelDefinition, type ISdkModel, ResponseKind } from '@stainlex/sdk-model';
import type { IOutputFile, IWrittenResource } from '@stainlex/writer-kit';

import { pythonImports } from '../constants/python-imports.constant.js';
import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IResourceClassNames } from '../interfaces/i-resource-class-names.js';
import type { IResourceFileParts } from '../interfaces/i-resource-file-parts.js';
import type { IResourceExportedNames } from '../interfaces/i-resource-exported-names.js';

/** The directory of the resource modules, as segments from the package root. */
const resourcesDirectory: readonly string[] = ['resources'];

/**
 * Writes the resource modules (`resources/<name>.py`) and `resources/__init__.py`.
 *
 * @remarks
 * The layout is the observed one (`wiki/03-stainless-reference/python-output-observed-v1-2.md`,
 * topic 6; `O resources/agency.py@b90fe1f`, `I resources/embeddings.py@12b6674`):
 * `from __future__ import annotations`, `import httpx`, the relative imports, `__all__` naming the
 * sync and async class, then the sync class (its wrapper properties, then its methods), the async
 * twin, and the four wrapper classes. The methods are `ResourceMethodService`'s and the wrappers
 * `ResourceWrapperService`'s; the import order is the formatter's (the observed isort keys).
 *
 * `resources/__init__.py` imports each module's classes and lists them in `__all__`, in resource
 * order, six per resource (`I resources/__init__.py:3-75@12b6674`; the module imports are sorted by
 * the formatter).
 */
export class ResourceFileService {
  /**
   * @param parts - the naming, layout, method, wrapper and import services.
   */
  constructor(private readonly parts: IResourceFileParts) {}

  /**
   * Builds one resource's module.
   *
   * @param model - the SDK model, inside the writer's scope.
   * @param location - the resource and its file.
   * @param modelsByName - the written models.
   * @returns the file, unformatted and without its header.
   * @throws UnwritableSdkModelException for a method the writer does not write yet (the scope check
   *   refuses it first).
   */
  buildResourceFile(
    model: ISdkModel,
    location: IWrittenResource,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
  ): IOutputFile {
    const { resource } = location;
    const classNames = this.parts.pythonNamingService.toResourceClassNames(
      resource.name,
      model.casing,
    );
    const methods = this.parts.pythonLayoutService.listWrittenMethods(resource.methods);
    const renderMethods = (isAsync: boolean): IPythonCodeBlock[] =>
      methods.map((method) =>
        this.parts.resourceMethodService.renderMethod(method, {
          modelsByName,
          arrayFormat: model.multipartSettings.arrayFormat,
          isAsync,
          isPerEndpointSecurity: model.client.isPerEndpointSecurity,
          hasIdempotencyHeader: model.client.idempotencyHeader !== null,
          casing: model.casing,
          resourceHeaders: resource.defaultHeaders,
          streamingHandlers: model.streamingHandlers,
        }),
      );
    const classBlocks = [
      this.renderResourceClass(classNames, false, renderMethods(false)),
      this.renderResourceClass(classNames, true, renderMethods(true)),
      ...this.parts.resourceWrapperService.renderWrapperClasses(
        resource.name,
        classNames,
        methods.map(({ name, responseKind }) => ({
          name,
          isBinaryResponse: responseKind === ResponseKind.binary,
        })),
      ),
    ];
    const publicNames = [classNames.sync, classNames.async];
    return {
      path: location.filePath,
      content: this.assembleModule(classBlocks, publicNames, methods.length > 0),
    };
  }

  /**
   * Builds `resources/__init__.py`.
   *
   * @param model - the SDK model, whose casing names the classes.
   * @param resources - the written resources, in config order.
   * @returns the file's content, unformatted and without its header.
   */
  buildResourcesIndex(model: ISdkModel, resources: readonly IWrittenResource[]): string {
    const namesByResource = resources.map(({ resource }): IResourceExportedNames => {
      const classNames = this.parts.pythonNamingService.toResourceClassNames(
        resource.name,
        model.casing,
      );
      return { resourceName: resource.name, names: this.listExportedClassNames(classNames) };
    });
    const publicNames = namesByResource.flatMap(({ names }) => names);
    return [
      ...namesByResource.map(
        ({ resourceName, names }) => `from .${resourceName} import ${names.join(', ')}`,
      ),
      '',
      `__all__ = [${publicNames.map((name) => JSON.stringify(name)).join(', ')}]`,
      '',
    ].join('\n');
  }

  /** The classes a resource module declares, in declaration order. */
  private listExportedClassNames(classNames: IResourceClassNames): string[] {
    return [
      classNames.sync,
      classNames.async,
      classNames.rawResponse,
      classNames.asyncRawResponse,
      classNames.streamingResponse,
      classNames.asyncStreamingResponse,
    ];
  }

  /**
   * One resource class: the wrapper properties, then the methods, each
   * member after a blank line; `pass` when it has neither.
   */
  private renderResourceClass(
    classNames: IResourceClassNames,
    isAsync: boolean,
    methodBlocks: readonly IPythonCodeBlock[],
  ): IPythonCodeBlock {
    const members = [
      this.parts.resourceWrapperService.renderWrapperProperties(classNames, isAsync),
      ...methodBlocks,
    ];
    const base = isAsync ? pythonImports.asyncApiResource : pythonImports.syncApiResource;
    return {
      lines: [
        `class ${isAsync ? classNames.async : classNames.sync}(${base.name}):`,
        ...(members.length === 0
          ? ['    pass']
          : members.flatMap(({ lines }, index) => [...(index === 0 ? [] : ['']), ...lines])),
      ],
      imports: [base, ...members.flatMap(({ imports }) => imports)],
    };
  }

  /** The module: the imports, `__all__`, then each class after two blank lines. */
  private assembleModule(
    classBlocks: readonly IPythonCodeBlock[],
    publicNames: readonly string[],
    hasMethods: boolean,
  ): string {
    const importLines = this.parts.typesModuleService.renderImports(
      classBlocks.flatMap(({ imports }) => imports),
      resourcesDirectory,
    );
    return [
      'from __future__ import annotations',
      '',
      ...(hasMethods ? ['import httpx', ''] : []),
      ...importLines,
      '',
      `__all__ = [${publicNames.map((name) => JSON.stringify(name)).join(', ')}]`,
      ...classBlocks.flatMap(({ lines }) => ['', '', ...lines]),
      '',
    ].join('\n');
  }
}
