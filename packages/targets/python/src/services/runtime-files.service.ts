import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

/**
 * `runtime/`, resolved the same way from `src/services/` and `dist/services/`.
 */
const defaultRuntimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));

/** The runtime files copied as they are: the bannerless runtime core (tier 2). */
const runtimeSourceDirectoryName = 'src';

/** The generated files written from a template: bannered (tier 1), named after the client. */
const templateDirectoryName = 'templates';

/** What a template writes where the client's class name goes, such as `__CLIENT__Error`. */
const clientNamePlaceholder = /__CLIENT__/g;

/** What the runtime core writes where the package's import name goes, such as `"_stainlex_pkg.resources"`. */
const packageNamePlaceholder = /_stainlex_pkg/g;

/** What the runtime core writes where the environment variable prefix goes, such as `STAINLEX_ENV_PREFIX_LOG`. */
const environmentVariablePrefixPlaceholder = /STAINLEX_ENV_PREFIX/g;

/** A line break as Windows, old Mac or POSIX tools write it. */
const lineBreakPattern = /\r\n?/g;

/**
 * Reads the Python skeleton's runtime files from this package's `runtime/` folder.
 *
 * @remarks
 * - `runtime/src/` holds the runtime core a Stainless SDK ships with no banner: the root modules
 *   (`_base_client.py`, `_models.py`, `_types.py`, `_compat.py`, `_qs.py`, `_files.py`, `py.typed`)
 *   and the `_utils/` package. They are copied into `src/<package>/`, folders included. Two names
 *   vary per SDK: `_stainlex_pkg` becomes the package's import name and `STAINLEX_ENV_PREFIX` the
 *   environment variable prefix. The evidence for each file is `pythonRuntimeProvenance`.
 * - `runtime/tests/` holds the runtime's pytest files. They are never shipped.
 * - `runtime/templates/` holds the bannered files whose only varying part is the client's name:
 *   `_exceptions.py` and `_resource.py`. `__CLIENT__` is replaced by the client's class name.
 * - Files are listed sorted and read LF only, so the result is the same on every platform (P3).
 */
export class RuntimeFilesService {
  /**
   * @param runtimeDirectory - the runtime folder; this package's `runtime/` by default.
   */
  constructor(private readonly runtimeDirectory: string = defaultRuntimeDirectory) {}

  /**
   * Reads the runtime core, with the package name and the environment variable prefix filled in.
   *
   * @param packageName - the package the files go into, and the name its modules import.
   * @param environmentVariablePrefix - the SDK's environment variable prefix, such as `ACME`.
   * @returns the files at `src/<package>/<path>`, in path order.
   */
  async readRuntimeFiles(
    packageName: string,
    environmentVariablePrefix: string,
  ): Promise<IOutputFile[]> {
    const files = await this.readFolder(runtimeSourceDirectoryName, packageName);
    return files.map(({ path, content }) => ({
      path,
      content: content
        .replace(packageNamePlaceholder, packageName)
        .replace(environmentVariablePrefixPlaceholder, environmentVariablePrefix),
    }));
  }

  /**
   * Reads the templates and fills in the client's name.
   *
   * @param packageName - the package the files go into.
   * @param clientClassName - the client's class name.
   * @returns the files at `src/<package>/<name>`, in name order, without their headers.
   */
  async readTemplateFiles(packageName: string, clientClassName: string): Promise<IOutputFile[]> {
    const files = await this.readFolder(templateDirectoryName, packageName);
    return files.map(({ path, content }) => ({
      path,
      content: content.replace(clientNamePlaceholder, clientClassName),
    }));
  }

  /**
   * Reads one folder's files, its sub-folders included.
   *
   * @param folderName - `src` or `templates`.
   * @param packageName - the package the files go into.
   * @returns the files at `src/<package>/<POSIX path>`, in path order, LF only.
   */
  private async readFolder(folderName: string, packageName: string): Promise<IOutputFile[]> {
    const folder = join(this.runtimeDirectory, folderName);
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    const relativePaths = entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
      .sort();
    return Promise.all(
      relativePaths.map(async (relativePath) => ({
        path: `src/${packageName}/${relativePath}`,
        content: (await readFile(join(folder, relativePath), 'utf8')).replace(
          lineBreakPattern,
          '\n',
        ),
      })),
    );
  }
}
