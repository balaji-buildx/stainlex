import type { IModelDefinition, ISdkModel } from '@stainlex/sdk-model';
import { initialSdkVersion, type IOutputFile, type IWrittenResource } from '@stainlex/writer-kit';

import { defaultRequiresPython } from '../constants/python-target.constant.js';
import type { PythonLayoutService } from './python-layout.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/** The connect timeout of the stock output, in seconds (`I _constants.py:6-11@12b6674`). */
const connectTimeoutSeconds = 5;

/**
 * The exception names the package root re-exports (`I __init__.py:81-89@12b6674`, part 2, topic 9),
 * after the client's own root error.
 */
const exportedErrorNames: readonly string[] = [
  'APIError',
  'APIStatusError',
  'APIConnectionError',
  'APITimeoutError',
  'BadRequestError',
  'AuthenticationError',
  'PermissionDeniedError',
  'NotFoundError',
  'ConflictError',
  'UnprocessableEntityError',
  'RateLimitError',
  'InternalServerError',
];

/**
 * Writes the Python skeleton's package files: `pyproject.toml` and the package's `__init__.py`,
 * `_version.py`, `_constants.py`, `resources/__init__.py` and `types/__init__.py`.
 *
 * @remarks
 * Every shape is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`):
 * - `pyproject.toml` (topic 2): Hatchling 1.26.3 with the wheel holding `src/<package_name>`, the
 *   httpx and pydantic ranges I and O declare, the typing-extensions, anyio and sniffio ranges O
 *   declares (`O pyproject.toml:11-18@b90fe1f`), which the runtime imports, and `requires-python`
 *   from `options.python_version_range`, else `>= 3.9`. distro is left out until the runtime
 *   imports it (task 406).
 * - `_version.py` (topic 1): the title and the version, the first version of a new SDK (F38).
 * - `_constants.py` (topic 4): the default timeout with the stock 5 s connect timeout, and the retry
 *   count and delays, all from the SDK model.
 * - The `__init__.py` files re-export with `X as X` (topic 1).
 */
export class PackageFileService {
  /**
   * @param pythonLayoutService - names the package and the files.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Builds every package file.
   *
   * @param model - the SDK model.
   * @param resources - the written resources.
   * @param models - the written models.
   * @returns the files, unformatted and without headers.
   */
  buildPackageFiles(
    model: ISdkModel,
    resources: readonly IWrittenResource[],
    models: readonly IModelDefinition[],
  ): IOutputFile[] {
    const packageRoot = `src/${this.pythonLayoutService.requirePackageName(model)}`;
    return [
      { path: `${packageRoot}/__init__.py`, content: this.renderPackageInit(model) },
      { path: `${packageRoot}/_version.py`, content: this.renderVersion(model) },
      { path: `${packageRoot}/_constants.py`, content: this.renderConstants(model) },
      {
        path: `${packageRoot}/resources/__init__.py`,
        content: this.renderResourcesInit(resources),
      },
      { path: `${packageRoot}/types/__init__.py`, content: this.renderTypesInit(models) },
    ];
  }

  /**
   * Builds `pyproject.toml`.
   *
   * @param model - the SDK model.
   * @returns the file. It carries no generated-file header: it is not Python source.
   */
  buildPyproject(model: ISdkModel): IOutputFile {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    const target = model.pythonTarget;
    const lines = [
      '[project]',
      `name = ${JSON.stringify(target?.projectName ?? packageName)}`,
      `version = ${JSON.stringify(initialSdkVersion)}`,
      'dependencies = [',
      '    "httpx>=0.23.0, <1",',
      '    "pydantic>=1.9.0, <3",',
      '    "typing-extensions>=4.14, <5",',
      '    "anyio>=3.5.0, <5",',
      '    "sniffio",',
      ']',
      `requires-python = ${JSON.stringify(target?.pythonVersionRange ?? defaultRequiresPython)}`,
      '',
      '[build-system]',
      'requires = ["hatchling==1.26.3"]',
      'build-backend = "hatchling.build"',
      '',
      '[tool.hatch.build.targets.wheel]',
      `packages = [${JSON.stringify(`src/${packageName}`)}]`,
    ];
    return { path: 'pyproject.toml', content: `${lines.join('\n')}\n` };
  }

  /** The package root: the client, its alias, the version, the errors, `file_from_path` and the sentinels. */
  private renderPackageInit(model: ISdkModel): string {
    const { className } = model.client;
    const names = [
      className,
      'Client',
      '__title__',
      '__version__',
      `${className}Error`,
      ...exportedErrorNames,
      'file_from_path',
      'BaseModel',
      'NOT_GIVEN',
      'NotGiven',
      'not_given',
      'Omit',
      'omit',
    ];
    return [
      // `_utils` is imported before anything that imports `_files`, which imports it back
      // (`O __init__.py:7@b90fe1f`).
      'from ._utils import file_from_path as file_from_path',
      `from ._client import ${className} as ${className}, Client as Client`,
      'from ._models import BaseModel as BaseModel',
      'from ._types import NOT_GIVEN as NOT_GIVEN, NotGiven as NotGiven, not_given as not_given, Omit as Omit, omit as omit',
      'from ._version import __title__ as __title__, __version__ as __version__',
      `from ._exceptions import ${[`${className}Error`, ...exportedErrorNames].map((name) => `${name} as ${name}`).join(', ')}`,
      '',
      `__all__ = [${names.map((name) => JSON.stringify(name)).join(', ')}]`,
      '',
    ].join('\n');
  }

  /** `_version.py`: the package's title and its version. */
  private renderVersion(model: ISdkModel): string {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    return `__title__ = ${JSON.stringify(packageName)}\n__version__ = ${JSON.stringify(initialSdkVersion)}\n`;
  }

  /** `_constants.py`: the timeout and retry defaults, from the SDK model. */
  private renderConstants(model: ISdkModel): string {
    const { timeoutMs, retryPolicy } = model.client;
    return [
      'import httpx',
      '',
      `DEFAULT_TIMEOUT = httpx.Timeout(timeout=${this.toSeconds(timeoutMs)}, connect=${this.toFloat(connectTimeoutSeconds)})`,
      `DEFAULT_MAX_RETRIES = ${retryPolicy.maxRetries}`,
      `INITIAL_RETRY_DELAY = ${this.toSeconds(retryPolicy.initialDelayMs)}`,
      `MAX_RETRY_DELAY = ${this.toSeconds(retryPolicy.maxDelayMs)}`,
      '',
    ].join('\n');
  }

  /** `resources/__init__.py`: each resource's class. */
  private renderResourcesInit(resources: readonly IWrittenResource[]): string {
    const lines = resources.map(
      ({ resource, className }) => `from .${resource.name} import ${className} as ${className}`,
    );
    return `${lines.join('\n')}\n`;
  }

  /** `types/__init__.py`: each model. */
  private renderTypesInit(models: readonly IModelDefinition[]): string {
    const lines = models.map(
      ({ name }) =>
        `from .${this.pythonNamingService.toModuleName(name)} import ${name} as ${name}`,
    );
    return `${lines.join('\n')}\n`;
  }

  /** Milliseconds as a Python float of seconds. */
  private toSeconds(milliseconds: number): string {
    return this.toFloat(milliseconds / 1000);
  }

  /** A number as a Python float literal, `60.0` rather than `60`. */
  private toFloat(value: number): string {
    return Number.isInteger(value) ? `${value}.0` : `${value}`;
  }
}
