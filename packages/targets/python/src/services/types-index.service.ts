import type { ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';

import type { IPythonTypeModule } from '../interfaces/i-python-type-module.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { TypesModuleService } from './types-module.service.js';

/** The `types/` package's directory, as segments from the package root. */
const typesDirectory: readonly string[] = ['types'];

/** The shared models' directory, as segments from the package root. */
const sharedDirectory: readonly string[] = ['types', 'shared'];

/**
 * Writes the `types/` package's index files: `types/__init__.py`, `types/shared/__init__.py` when a
 * model is shared, and the `__init__.py` of each package a sub-resource's types are in.
 *
 * @remarks
 * The shapes are the observed ones (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 1):
 * - each re-exports one name per module with the `X as X` form: the model, the params twin, the
 *   method's params type, or a streaming split's union (`A types/__init__.py:90,112@40155da`), never
 *   an inline object's class;
 * - `types/__init__.py` starts with `from __future__ import annotations` and re-exports the shared
 *   models from `.shared` (`O types/__init__.py:3-5@b90fe1f`); `types/shared/__init__.py` does not
 *   (`O types/shared/__init__.py@b90fe1f`).
 * - a sub-resource's package starts with `from __future__ import annotations` and re-exports its own
 *   modules alone, and each package above it holding no module has that line only
 *   (`I types/classifications/universal/__init__.py:3-6`, `types/classifications/__init__.py:3@12b6674`;
 *   `A types/messages/__init__.py:3-15@40155da`); `types/__init__.py` re-exports none of them
 *   (`I types/__init__.py:3-10@12b6674`).
 * - The lines' order is the formatter's import sort (`length-sort`), so it is not fixed here.
 */
export class TypesIndexService {
  /**
   * @param pythonLayoutService - names the files.
   * @param typesModuleService - writes a module relative to the index.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly typesModuleService: TypesModuleService,
  ) {}

  /**
   * Builds the index files.
   *
   * @param model - the SDK model.
   * @param modules - every written `types/` module.
   * @returns `types/__init__.py`, `types/shared/__init__.py` when a module is shared, then each
   *   sub-resource package's index in the order its first module comes; unformatted and without
   *   headers.
   */
  buildIndexFiles(model: ISdkModel, modules: readonly IPythonTypeModule[]): IOutputFile[] {
    const sharedModules = modules.filter(({ modulePath }) =>
      this.isIn(modulePath, sharedDirectory),
    );
    const topModules = modules.filter(({ modulePath }) => this.isIn(modulePath, typesDirectory));
    const sharedNames = sharedModules.map(
      ({ exportedName }) => `${exportedName} as ${exportedName}`,
    );
    const typesLines = [
      'from __future__ import annotations',
      '',
      ...(sharedNames.length === 0 ? [] : [`from .shared import ${sharedNames.join(', ')}`]),
      ...topModules.map((module) => this.toReexportLine(typesDirectory, module)),
    ];
    const files = [
      {
        path: this.pythonLayoutService.toModuleFilePath(model, [...typesDirectory, '__init__']),
        content: `${typesLines.join('\n')}\n`,
      },
    ];
    const sharedLines = sharedModules.map((module) => this.toReexportLine(sharedDirectory, module));
    return [
      ...files,
      ...(sharedModules.length === 0
        ? []
        : [
            {
              path: this.pythonLayoutService.toModuleFilePath(model, [
                ...sharedDirectory,
                '__init__',
              ]),
              content: `${sharedLines.join('\n')}\n`,
            },
          ]),
      ...this.listPackageDirectories(modules).map((directory) => ({
        path: this.pythonLayoutService.toModuleFilePath(model, [...directory, '__init__']),
        content: `${[
          'from __future__ import annotations',
          '',
          ...modules
            .filter(({ modulePath }) => this.isIn(modulePath, directory))
            .map((module) => this.toReexportLine(directory, module)),
        ].join('\n')}\n`,
      })),
    ];
  }

  /**
   * Lists the packages below `types/` that sub-resources' modules are in, each package above such a
   * one included, outermost first, in the order their first module comes; `types/shared/` is not one.
   */
  private listPackageDirectories(modules: readonly IPythonTypeModule[]): string[][] {
    const directories = new Map<string, string[]>();
    for (const { modulePath } of modules) {
      const isNested = modulePath.length > typesDirectory.length + 1;
      if (isNested && !this.isIn(modulePath, sharedDirectory)) {
        for (let depth = typesDirectory.length + 1; depth < modulePath.length; depth += 1) {
          const directory = modulePath.slice(0, depth);
          directories.set(directory.join('/'), directory);
        }
      }
    }
    return [...directories.values()];
  }

  /** Says whether a module sits directly in a directory. */
  private isIn(modulePath: readonly string[], directory: readonly string[]): boolean {
    return (
      modulePath.length === directory.length + 1 &&
      directory.every((segment, index) => modulePath[index] === segment)
    );
  }

  /** `from .<module> import <Name> as <Name>`. */
  private toReexportLine(directory: readonly string[], module: IPythonTypeModule): string {
    const relativeModule = this.typesModuleService.toRelativeModule(directory, module.modulePath);
    return `from ${relativeModule} import ${module.exportedName} as ${module.exportedName}`;
  }
}
