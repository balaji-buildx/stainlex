import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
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

/** A line break as Windows, old Mac or POSIX tools write it. */
const lineBreakPattern = /\r\n?/g;

/**
 * Reads the Python skeleton's runtime files from this package's `runtime/` folder.
 *
 * @remarks
 * - `runtime/src/` holds the runtime core a Stainless SDK ships with no banner: `_base_client.py`,
 *   `_models.py`, `_types.py`, `_compat.py` and `py.typed`. They are copied into `src/<package>/` as
 *   they are. Each is a minimal slice written for stainlex in the observed shape, never a copy
 *   (the report of task 325 cites each against the observed pages).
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
   * Reads the runtime core.
   *
   * @param packageName - the package the files go into.
   * @returns the files at `src/<package>/<name>`, in name order.
   */
  async readRuntimeFiles(packageName: string): Promise<IOutputFile[]> {
    return this.readFolder(runtimeSourceDirectoryName, packageName, null);
  }

  /**
   * Reads the templates and fills in the client's name.
   *
   * @param packageName - the package the files go into.
   * @param clientClassName - the client's class name.
   * @returns the files at `src/<package>/<name>`, in name order, without their headers.
   */
  async readTemplateFiles(packageName: string, clientClassName: string): Promise<IOutputFile[]> {
    return this.readFolder(templateDirectoryName, packageName, clientClassName);
  }

  /**
   * Reads one folder's files.
   *
   * @param folderName - `src` or `templates`.
   * @param packageName - the package the files go into.
   * @param clientClassName - the name `__CLIENT__` becomes, or `null` to copy as they are.
   */
  private async readFolder(
    folderName: string,
    packageName: string,
    clientClassName: string | null,
  ): Promise<IOutputFile[]> {
    const folder = join(this.runtimeDirectory, folderName);
    const names = (await readdir(folder)).sort();
    return Promise.all(
      names.map(async (name) => {
        const content = (await readFile(join(folder, name), 'utf8')).replace(
          lineBreakPattern,
          '\n',
        );
        return {
          path: `src/${packageName}/${name}`,
          content:
            clientClassName === null
              ? content
              : content.replace(clientNamePlaceholder, clientClassName),
        };
      }),
    );
  }
}
