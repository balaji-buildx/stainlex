import { posix } from 'node:path';

import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import type { IResourceLocation } from '../interfaces/i-resource-location.js';
import type { ITypeScriptImport } from '../interfaces/i-typescript-import.js';
import type { ITypeScriptSourceFile } from '../interfaces/i-typescript-source-file.js';
import {
  resourceIndexFilePath,
  topLevelFilePath,
} from '../constants/resource-file-paths.constant.js';
import type { ResourceLayoutService } from './resource-layout.service.js';
import type { ResourceTypeDeclarationService } from './resource-type-declaration.service.js';
import type { MethodOwnedTypeService } from './method-owned-type.service.js';
import type { SourceFileRendererService } from './source-file-renderer.service.js';

/**
 * Builds the files that only re-export: `src/resources/index.ts`, and for each resource with
 * sub-resources its directory's `index.ts` and the file of its name beside that directory, in the
 * layout of a Stainless SDK (`resources/messages.ts` is `export * from './messages/index'`); and the
 * root modules that only re-export (`src/error.ts`, `src/resources.ts`, ...).
 */
export class ResourceIndexFileService {
  /**
   * @param resourceLayoutService - says what is written and where, and writes import specifiers.
   * @param resourceTypeDeclarationService - names the types each resource's methods declare.
   * @param sourceFileRendererService - describes the re-export statements.
   * @param methodOwnedTypeService - names each resource's websocket and webhook types.
   */
  constructor(
    private readonly resourceLayoutService: ResourceLayoutService,
    private readonly resourceTypeDeclarationService: ResourceTypeDeclarationService,
    private readonly sourceFileRendererService: SourceFileRendererService,
    private readonly methodOwnedTypeService: MethodOwnedTypeService,
  ) {}

  /**
   * Builds `src/resources/index.ts`: one re-export per top-level resource of its class and its
   * types, then one per models-only file of its models, then the client methods' types.
   *
   * @param locations - every written resource.
   * @param model - the SDK model.
   * @returns the source file.
   */
  buildResourceIndexFile(
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptSourceFile {
    const { resourceLayoutService } = this;
    const resourceExports = locations
      .filter(({ names }) => names.length === 1)
      .map((location) => this.buildLocationExport(resourceIndexFilePath, location, model));
    const modelOnlyExports = resourceLayoutService
      .listModelOnlyResourcePaths(model)
      .map((resourcePath) =>
        this.buildReExport(
          resourceIndexFilePath,
          resourceLayoutService.toModelOnlyFilePath(resourcePath),
          resourceLayoutService
            .listWrittenModels(resourcePath, model)
            .map(({ name }) => `type ${name}`),
        ),
      );
    const topLevelTypeNames = this.resourceTypeDeclarationService.listMethodTypeNames(
      resourceLayoutService.listWrittenMethods(model.client.methods),
      model,
    );
    return {
      path: resourceIndexFilePath,
      imports: [
        ...resourceExports,
        ...modelOnlyExports,
        ...(topLevelTypeNames.length === 0
          ? []
          : [
              this.buildReExport(
                resourceIndexFilePath,
                topLevelFilePath,
                topLevelTypeNames.map((name) => `type ${name}`),
              ),
            ]),
      ],
      declarations: [],
    };
  }

  /**
   * Builds, for each resource with written sub-resources, its directory's `index.ts`, which
   * re-exports its sub-resources and itself, and the file of its name beside the directory, which
   * re-exports that index.
   *
   * @param locations - every written resource.
   * @param model - the SDK model.
   * @returns two files per resource with sub-resources, in resource order.
   */
  buildSubresourceIndexFiles(
    locations: readonly IResourceLocation[],
    model: ISdkModel,
  ): ITypeScriptSourceFile[] {
    return locations
      .filter(({ hasSubresources }) => hasSubresources)
      .flatMap((location) => {
        const directory = posix.dirname(location.filePath);
        const indexPath = `${directory}/index.ts`;
        const children = this.resourceLayoutService.listChildren(location, locations);
        return [
          {
            path: indexPath,
            imports: [...children, location].map((exported) =>
              this.buildLocationExport(indexPath, exported, model),
            ),
            declarations: [],
          },
          {
            path: `${directory}.ts`,
            imports: [this.buildReExport(`${directory}.ts`, indexPath, [])],
            declarations: [],
          },
        ];
      });
  }

  /**
   * Builds AN's root modules that only re-export, so each `<pkg>/<name>` subpath AN publishes resolves
   * (AN-M2c 6; M2c task 105 derives the `exports` map from the written paths): `src/<name>.ts`, a
   * deprecated `export *` of `./core/<name>`, for `api-promise`, `error`, `resource`, `streaming` and
   * `uploads`, and for `pagination` when the SDK has no pagination scheme (with one,
   * `PaginationFileService` writes the page classes there); and `src/resources.ts`, an `export *` of
   * `./resources/index` (AN-M2c 13). AN `src/api-promise.ts`, `error.ts`, `pagination.ts`,
   * `resource.ts`, `resources.ts`, `streaming.ts` and `uploads.ts`, read in the installed package.
   *
   * @param model - the SDK model.
   * @returns the files, rendered without the generated-file header.
   */
  buildRootModuleFiles(model: ISdkModel): IOutputFile[] {
    const renderer = this.sourceFileRendererService;
    const coreModuleNames = [
      'api-promise',
      'error',
      ...(model.paginationSchemes.length === 0 ? ['pagination'] : []),
      'resource',
      'streaming',
      'uploads',
    ];
    const coreReExports = coreModuleNames.map((name) => {
      const { path, content } = renderer.render({
        path: `src/${name}.ts`,
        imports: [this.buildReExport(`src/${name}.ts`, `src/core/${name}.ts`, [])],
        declarations: [],
      });
      return {
        path,
        content: `${renderer.renderDocComment(`@deprecated Import from ./core/${name} instead`)}${content}`,
      };
    });
    return [
      ...coreReExports,
      renderer.render({
        path: 'src/resources.ts',
        imports: [this.buildReExport('src/resources.ts', resourceIndexFilePath, [])],
        declarations: [],
      }),
    ];
  }

  /**
   * Re-exports a resource's class and types from the file that declares them, or, for a resource
   * with sub-resources, from its directory's index, which holds theirs too.
   */
  private buildLocationExport(
    fromPath: string,
    location: IResourceLocation,
    model: ISdkModel,
  ): ITypeScriptImport {
    const { resource } = location;
    const modelNames = this.resourceLayoutService
      .listWrittenModels(location.names, model)
      .map(({ name }) => name);
    const typeNames = [
      ...modelNames,
      ...this.resourceTypeDeclarationService.listMethodTypeNames(
        this.resourceLayoutService.listWrittenMethods(resource.methods),
        model,
      ),
      ...this.methodOwnedTypeService.listMethodOwnedTypes(location, model).map(({ name }) => name),
    ];
    return this.buildReExport(fromPath, location.filePath, [
      location.className,
      ...typeNames.map((typeName) => `type ${typeName}`),
    ]);
  }

  /**
   * Re-exports some bindings of one file from another; no bindings is `export * from`.
   */
  private buildReExport(
    fromPath: string,
    toPath: string,
    bindings: readonly string[],
  ): ITypeScriptImport {
    return {
      ...this.sourceFileRendererService.buildNamedImport(
        this.resourceLayoutService.toModuleSpecifier(fromPath, toPath),
        bindings,
      ),
      isReExport: true,
    };
  }
}
