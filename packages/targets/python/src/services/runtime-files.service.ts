import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IOutputFile } from '@stainlex/writer-kit';

import { banneredTemplateNames } from '../constants/runtime-templates.constant.js';
import type { IRuntimeTemplateFiles } from '../interfaces/i-runtime-template-files.js';

/**
 * `runtime/`, resolved the same way from `src/services/` and `dist/services/`.
 */
const defaultRuntimeDirectory = fileURLToPath(new URL('../../runtime/', import.meta.url));

/** The runtime files copied as they are: the bannerless runtime core (tier 2). */
const runtimeSourceDirectoryName = 'src';

/** The files written from a template: each names the client, or holds slots the writer fills. */
const templateDirectoryName = 'templates';

/** The runtime files shipped only when the SDK needs them: the JSON Lines decoder. */
const conditionalDirectoryName = 'conditional';

/** The runtime file shipped only with an OAuth2 client-credentials scheme: `_oauth.py`. */
const oauthDirectoryName = 'oauth';

/** The templates of the SDK's own test suite, written under `tests/`: `conftest.py`, `utils.py`, `test_client.py`. */
const sdkTestsDirectoryName = 'sdk-tests';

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
 *   (`_compat.py`, `_qs.py`, `_files.py`, `py.typed`)
 *   and the `_utils/` package. They are copied into `src/<package>/`, folders included. Two names
 *   vary per SDK: `_stainlex_pkg` becomes the package's import name and `STAINLEX_ENV_PREFIX` the
 *   environment variable prefix. The evidence for each file is `pythonRuntimeProvenance`.
 * - `runtime/tests/` holds the runtime's pytest files. They are never shipped.
 * - `runtime/templates/` holds the files that name the client or hold slots. `__CLIENT__` is
 *   replaced by the client's class name and `_stainlex_pkg` by the package name. `_exceptions.py`
 *   and `_resource.py` carry the banner, as in I and O (`banneredTemplateNames`); `_response.py`,
 *   `_streaming.py`, `_types.py`, `_models.py` and `_base_client.py` are bannerless runtime core whose
 *   slots `RuntimeTemplateService` fills.
 * - `runtime/conditional/` holds `_decoders/jsonl.py`, which ships only when a JSON Lines method is
 *   written.
 * - `runtime/oauth/` holds `_oauth.py`, which ships only with an OAuth2 client-credentials scheme.
 *   It is written to the F11 contract: no Python SDK has one (M5 design §3.0.2), so it is generated
 *   output with the banner, not runtime core.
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
   * Reads the templates and fills in the client's and the package's names; the slots are left to
   * `RuntimeTemplateService`.
   *
   * @param packageName - the package the files go into, and the name its error texts give.
   * @param clientClassName - the client's class name.
   * @returns the bannered and the slotted files at `src/<package>/<name>`, each in name order,
   *   without headers.
   */
  async readTemplateFiles(
    packageName: string,
    clientClassName: string,
  ): Promise<IRuntimeTemplateFiles> {
    const files = (await this.readFolder(templateDirectoryName, packageName)).map(
      ({ path, content }) => ({
        path,
        content: content
          .replace(clientNamePlaceholder, clientClassName)
          .replace(packageNamePlaceholder, packageName),
      }),
    );
    const isBannered = ({ path }: IOutputFile): boolean =>
      banneredTemplateNames.has(path.slice(path.lastIndexOf('/') + 1));
    return {
      bannered: files.filter(isBannered),
      slotted: files.filter((file) => !isBannered(file)),
    };
  }

  /**
   * Reads the JSON Lines decoder, shipped only when a JSON Lines method is written.
   *
   * @param packageName - the package the files go into.
   * @returns `src/<package>/_decoders/jsonl.py`.
   */
  readJsonLinesFiles(packageName: string): Promise<IOutputFile[]> {
    return this.readFolder(conditionalDirectoryName, packageName);
  }

  /**
   * Reads the token manager, shipped only when a scheme is an OAuth2 client-credentials flow.
   *
   * @param packageName - the package the files go into.
   * @param clientClassName - the client's class name, which names the error the manager raises.
   * @returns `src/<package>/_oauth.py`, without its header.
   */
  async readOAuthFiles(packageName: string, clientClassName: string): Promise<IOutputFile[]> {
    const files = await this.readFolder(oauthDirectoryName, packageName);
    return files.map(({ path, content }) => ({
      path,
      content: content.replace(clientNamePlaceholder, clientClassName),
    }));
  }

  /**
   * Reads the templates of the SDK's test suite (M5a task 421), with the package, client and
   * environment-prefix names filled; the test client's options are left for
   * `PythonTestFileService` to fill.
   *
   * @param packageName - the package the tests import.
   * @param clientClassName - the client's class name.
   * @param environmentVariablePrefix - the prefix of the client's environment variables.
   * @returns `tests/conftest.py`, `tests/test_client.py` and `tests/utils.py`, without a header.
   */
  async readTestFiles(
    packageName: string,
    clientClassName: string,
    environmentVariablePrefix: string,
  ): Promise<IOutputFile[]> {
    const files = await this.readFolder(sdkTestsDirectoryName, packageName, 'tests/');
    return files.map(({ path, content }) => ({
      path,
      content: content
        .replace(clientNamePlaceholder, clientClassName)
        .replace(packageNamePlaceholder, packageName)
        .replace(environmentVariablePrefixPlaceholder, environmentVariablePrefix),
    }));
  }

  /**
   * Reads one folder's files, its sub-folders included.
   *
   * @param folderName - `src`, `templates`, `conditional`, `oauth` or `sdk-tests`.
   * @param packageName - the package the files go into.
   * @param pathPrefix - the folder they are written under: the package's by default.
   * @returns the files at `<pathPrefix><POSIX path>`, in path order, LF only.
   */
  private async readFolder(
    folderName: string,
    packageName: string,
    pathPrefix = `src/${packageName}/`,
  ): Promise<IOutputFile[]> {
    const folder = join(this.runtimeDirectory, folderName);
    const entries = await readdir(folder, { recursive: true, withFileTypes: true });
    const relativePaths = entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
      .sort();
    return Promise.all(
      relativePaths.map(async (relativePath) => ({
        path: `${pathPrefix}${relativePath}`,
        content: (await readFile(join(folder, relativePath), 'utf8')).replace(
          lineBreakPattern,
          '\n',
        ),
      })),
    );
  }
}
