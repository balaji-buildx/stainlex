import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

import { paginationRuntimeFilePath } from '../constants/resource-file-paths.constant.js';

/** `runtime/src/`, resolved the same way from `src/services/` and from `dist/services/`. */
const defaultRuntimeSourceDirectory = fileURLToPath(new URL('../../runtime/src/', import.meta.url));

/**
 * The typecheck-only stand-in for the generated `src/client.ts`. It exists so the runtime compiles
 * on its own, and must never reach an SDK, where the real client takes its place.
 */
const clientStandInPath = 'client.d.ts';

/** The runtime's own unit tests. They test the runtime here and never ship. */
const runtimeSpecSuffix = '.spec.ts';

/** The runtime's placeholder for the client class, renamed to the SDK's client class on copy. */
const clientPlaceholderPattern = /\bStainlexClient\b/g;

/** The runtime's placeholder for the root error class, renamed to `<Client>Error` on copy. */
const errorPlaceholderPattern = /\bStainlexError\b/g;

/**
 * Copies the SDK runtime files (`runtime/src/**`) into the SDK's `src/`, renaming the client
 * placeholders where the SDK model says to (architecture v2, SDK runtime files).
 *
 * @remarks
 * The runtime files are hand-written SDK code shaped like lithic-node v0.143.0, so apart from the two
 * placeholder names they are copied byte for byte. `StainlexClient` becomes the client class
 * (`Acme`), which `core/resource.ts` types its client as; `StainlexError` becomes the root error
 * class (`AcmeError`, F16). The runtime's specs and its client stand-in are left behind, and so is
 * `core/pagination.ts` in an SDK with no pagination scheme, whose client has no `requestAPIList`
 * for it to call (F13).
 */
export class RuntimeFilesService {
  /**
   * @param runtimeSourceDirectory - the runtime tree to copy; this package's `runtime/src/` by default.
   */
  constructor(private readonly runtimeSourceDirectory: string = defaultRuntimeSourceDirectory) {}

  /**
   * Reads every runtime file that ships, renamed for one SDK.
   *
   * @param clientClassName - the SDK's client class, for example `Acme`.
   * @param isPaginated - whether the SDK has a pagination scheme, so ships the page machinery.
   * @returns the files at `src/<path inside runtime/src>`, sorted by path so output order never
   *   depends on the file system (P3).
   */
  async readRuntimeFiles(clientClassName: string, isPaginated: boolean): Promise<IOutputFile[]> {
    const relativePaths = (await this.listShippedPaths())
      .filter((path) => isPaginated || path !== paginationRuntimeFilePath)
      .sort();
    return Promise.all(
      relativePaths.map(async (relativePath) => {
        const content = await readFile(join(this.runtimeSourceDirectory, relativePath), 'utf8');
        return {
          path: `src/${relativePath}`,
          content: content
            .replace(clientPlaceholderPattern, clientClassName)
            .replace(errorPlaceholderPattern, `${clientClassName}Error`),
        };
      }),
    );
  }

  /**
   * Lists the runtime files that ship, as POSIX paths relative to `runtime/src/`.
   */
  private async listShippedPaths(): Promise<string[]> {
    const entries = await readdir(this.runtimeSourceDirectory, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(this.runtimeSourceDirectory, join(entry.parentPath, entry.name))
          .split(sep)
          .join('/'),
      )
      .filter((path) => path !== clientStandInPath && !path.endsWith(runtimeSpecSuffix));
  }
}
