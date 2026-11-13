import type { IModelDefinition, ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile, IWrittenResource } from '@stainlex/writer-kit';

import { pythonImports } from '../constants/python-imports.constant.js';
import { PythonResourceSurface } from '../enums/python-resource-surface.enum.js';
import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IResourceClassNames } from '../interfaces/i-resource-class-names.js';
import type { IResourceFileParts } from '../interfaces/i-resource-file-parts.js';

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
 *
 * With {@link PythonResourceSurface.withoutResponseWrappers}, both files leave out the four wrapper
 * classes, and the resource classes their `with_raw_response` and `with_streaming_response`.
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
   * @param surface - which classes to declare.
   * @returns the file, unformatted and without its header.
   * @throws UnwritableSdkModelException for a method the writer does not write yet (the scope check
   *   refuses it first).
   */
  buildResourceFile(
    model: ISdkModel,
    location: IWrittenResource,
    modelsByName: ReadonlyMap<string, IModelDefinition>,
    surface: PythonResourceSurface,
  ): IOutputFile {
    const { resource } = location;
    const classNames = this.parts.pythonNamingService.toResourceClassNames(
      resource.name,
      model.casing,
    );
    const methods = this.parts.pythonLayoutService.listWrittenMethods(resource.methods);
    const isFull = surface === PythonResourceSurface.full;
    const renderMethods = (isAsync: boolean): IPythonCodeBlock[] =>
      methods.map((method) =>
        this.parts.resourceMethodService.renderMethod(method, { modelsByName, isAsync }),
      );
    const classBlocks = [
      this.renderResourceClass(classNames, false, isFull, renderMethods(false)),
      this.renderResourceClass(classNames, true, isFull, renderMethods(true)),
      ...(isFull
        ? this.parts.resourceWrapperService.renderWrapperClasses(
            resource.name,
            classNames,
            methods.map(({ name }) => name),
          )
        : []),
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
   * @param surface - which classes each module declares.
   * @returns the file's content, unformatted and without its header.
   */
  buildResourcesIndex(
    model: ISdkModel,
    resources: readonly IWrittenResource[],
    surface: PythonResourceSurface,
  ): string {
    const namesByResource = resources.map(({ resource }): [string, string[]] => {
      const classNames = this.parts.pythonNamingService.toResourceClassNames(
        resource.name,
        model.casing,
      );
      return [resource.name, this.listExportedClassNames(classNames, surface)];
    });
    const publicNames = namesByResource.flatMap(([, names]) => names);
    return [
      ...namesByResource.map(([name, names]) => `from .${name} import ${names.join(', ')}`),
      '',
      `__all__ = [${publicNames.map((name) => JSON.stringify(name)).join(', ')}]`,
      '',
    ].join('\n');
  }

  /** The classes a resource module declares, in declaration order. */
  private listExportedClassNames(
    classNames: IResourceClassNames,
    surface: PythonResourceSurface,
  ): string[] {
    return surface === PythonResourceSurface.full
      ? [
          classNames.sync,
          classNames.async,
          classNames.rawResponse,
          classNames.asyncRawResponse,
          classNames.streamingResponse,
          classNames.asyncStreamingResponse,
        ]
      : [classNames.sync, classNames.async];
  }

  /**
   * One resource class: the wrapper properties when the surface has them, then the methods, each
   * member after a blank line; `pass` when it has neither.
   */
  private renderResourceClass(
    classNames: IResourceClassNames,
    isAsync: boolean,
    hasWrappers: boolean,
    methodBlocks: readonly IPythonCodeBlock[],
  ): IPythonCodeBlock {
    const members = [
      ...(hasWrappers
        ? [this.parts.resourceWrapperService.renderWrapperProperties(classNames, isAsync)]
        : []),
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
