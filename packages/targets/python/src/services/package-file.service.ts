import type { IPythonHttpLimitsModel, ISdkModel } from '@stainlex/sdk-model';
import { initialSdkVersion, type IOutputFile } from '@stainlex/writer-kit';

import { defaultRequiresPython } from '../constants/python-target.constant.js';
import type { ClientEnvironmentService } from './client-environment.service.js';
import type { PythonLayoutService } from './python-layout.service.js';

/** The connect timeout of the stock output, in seconds (`I _constants.py:6-11@12b6674`). */
const connectTimeoutSeconds = 5;

/**
 * The stock size of the connection pool and its idle connections kept alive, the same in I and O
 * (`I _constants.py:11@12b6674`, `O _constants.py:11@b90fe1f`). `client_settings.python.default_http_limits`
 * overrides each; a limit the config leaves out keeps its stock value.
 */
const stockMaxConnections = 100;
const stockMaxKeepaliveConnections = 20;

/**
 * The exception names the package root re-exports (`I __init__.py:11-27,49@12b6674`, part 2, topic 9),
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
  'APIResponseValidationError',
];

/** The wording of the default-timeout comment the references show, by the timeout in milliseconds. */
const observedTimeoutComments: ReadonlyMap<number, string> = new Map([
  [60_000, '1 minute'],
  [600_000, '10 minutes'],
]);

/** What the package root re-exports from `_response` (`I __init__.py:11,62-63@12b6674`, with `Stream` and `AsyncStream` from `_client`, `:8`). */
const responseNames: readonly string[] = ['APIResponse', 'AsyncAPIResponse'];

/** What the package root re-exports from `_constants` (`O __init__.py:22,78-83@b90fe1f`). */
const constantNames: readonly string[] = [
  'DEFAULT_TIMEOUT',
  'DEFAULT_MAX_RETRIES',
  'DEFAULT_CONNECTION_LIMITS',
];

/** The default httpx clients the package root re-exports from `_base_client` (`O __init__.py:39,78-83@b90fe1f`). */
const httpxClientNames: readonly string[] = [
  'DefaultHttpxClient',
  'DefaultAsyncHttpxClient',
  'DefaultAioHttpClient',
];

/**
 * The module's last lines: each exported name is made to say it lives in the package, so an error
 * message reads `acme.NotFoundError` rather than `acme._exceptions.NotFoundError`
 * (`I __init__.py:81-91@12b6674`). A name that cannot take the
 * attribute, such as a dict, is skipped.
 */
const moduleRewriteLines: readonly string[] = [
  '# Update the __module__ attribute for exported symbols so that',
  '# error messages point to this module instead of the module',
  '# it was originally defined in.',
  '__locals = locals()',
  'for __name in __all__:',
  '    if not __name.startswith("__"):',
  '        try:',
  '            __locals[__name].__module__ = __package__',
  '        except (TypeError, AttributeError):',
  '            pass',
];

/** `X as X`, the re-export spelling of the observed `__init__` files (part 1, topic 1). */
function reexport(name: string): string {
  return `${name} as ${name}`;
}

/**
 * Writes the Python skeleton's package files: `pyproject.toml` and the package's `__init__.py`,
 * `_version.py` and `_constants.py` (`types/__init__.py` is `TypesIndexService`'s and
 * `resources/__init__.py` `ResourceFileService`'s).
 *
 * @remarks
 * Every shape is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`):
 * - `pyproject.toml` (topic 2): Hatchling 1.26.3 with the wheel holding `src/<package_name>`, the
 *   httpx and pydantic ranges I and O declare, the typing-extensions, anyio and sniffio ranges O
 *   and distro ranges O declares (`O pyproject.toml:11-18@b90fe1f`), which the runtime imports, the
 *   `aiohttp` extra that `DefaultAioHttpClient` names (`I pyproject.toml:43-44@12b6674`,
 *   `O pyproject.toml:43-44@b90fe1f`), and `requires-python` from `options.python_version_range`,
 *   else `>= 3.9`.
 * - `_version.py` (topic 1): the title and the version, the first version of a new SDK (F38).
 * - `_constants.py` (topic 4): the default timeout with the stock 5 s connect timeout, the retry
 *   count and delays, all from the SDK model, and the stock connection limits.
 * - The `__init__.py` files re-export with `X as X` (topic 1).
 */
export class PackageFileService {
  /**
   * @param pythonLayoutService - names the package and the files.
   * @param clientEnvironmentService - says whether the package root re-exports `ENVIRONMENTS`.
   */
  constructor(
    private readonly pythonLayoutService: PythonLayoutService,
    private readonly clientEnvironmentService: ClientEnvironmentService,
  ) {}

  /**
   * Builds every package file.
   *
   * @param model - the SDK model.
   * @returns the files, unformatted and without headers.
   */
  buildPackageFiles(model: ISdkModel): IOutputFile[] {
    const packageRoot = `src/${this.pythonLayoutService.requirePackageName(model)}`;
    return [
      { path: `${packageRoot}/__init__.py`, content: this.renderPackageInit(model) },
      { path: `${packageRoot}/_version.py`, content: this.renderVersion(model) },
      { path: `${packageRoot}/_constants.py`, content: this.renderConstants(model) },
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
      '    "distro>=1.7.0, <2",',
      '    "sniffio",',
      ']',
      `requires-python = ${JSON.stringify(target?.pythonVersionRange ?? defaultRequiresPython)}`,
      '',
      '[project.optional-dependencies]',
      'aiohttp = ["aiohttp", "httpx_aiohttp>=0.1.9"]',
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

  /**
   * The package root: the clients, the aliases, the version, the errors, the constants, the default
   * httpx clients, `file_from_path`, the sentinels and the lazy `resources` (`O __init__.py@b90fe1f`).
   */
  private renderPackageInit(model: ISdkModel): string {
    const { className } = model.client;
    const clientNames = [
      ...(this.clientEnvironmentService.hasNamedEnvironments(model.client) ? ['ENVIRONMENTS'] : []),
      className,
      `Async${className}`,
      'Client',
      'AsyncClient',
      'Timeout',
      'Transport',
      'ProxiesTypes',
      'RequestOptions',
      'Stream',
      'AsyncStream',
    ];
    const errorNames = [`${className}Error`, ...exportedErrorNames];
    const names = [
      'types',
      ...clientNames,
      '__title__',
      '__version__',
      ...errorNames,
      'file_from_path',
      'BaseModel',
      'NOT_GIVEN',
      'NotGiven',
      'not_given',
      'Omit',
      'omit',
      ...responseNames,
      ...constantNames,
      ...httpxClientNames,
    ];
    return [
      'import typing as _t',
      '',
      // `_utils` is imported before anything that imports `_files`, which imports it back
      // (`O __init__.py:7@b90fe1f`).
      'from . import types as types',
      'from ._utils import file_from_path as file_from_path',
      `from ._client import ${clientNames.map(reexport).join(', ')}`,
      'from ._models import BaseModel as BaseModel',
      'from ._types import NOT_GIVEN as NOT_GIVEN, NotGiven as NotGiven, not_given as not_given, Omit as Omit, omit as omit',
      'from ._version import __title__ as __title__, __version__ as __version__',
      `from ._response import ${responseNames.map(reexport).join(', ')}`,
      `from ._constants import ${constantNames.map(reexport).join(', ')}`,
      `from ._exceptions import ${errorNames.map(reexport).join(', ')}`,
      `from ._base_client import ${httpxClientNames.map(reexport).join(', ')}`,
      '',
      `__all__ = [${names.map((name) => JSON.stringify(name)).join(', ')}]`,
      '',
      'if not _t.TYPE_CHECKING:',
      '    from ._utils._resources_proxy import resources as resources',
      '',
      ...moduleRewriteLines,
    ].join('\n');
  }

  /** `_version.py`: the package's title and its version. */
  private renderVersion(model: ISdkModel): string {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    return `__title__ = ${JSON.stringify(packageName)}\n__version__ = ${JSON.stringify(initialSdkVersion)}\n`;
  }

  /**
   * `_constants.py`: the two internal header names the response wrappers use
   * (`O _constants.py:5-6@b90fe1f`, the same in I), then the timeout and retry defaults, from the SDK
   * model, and the connection limits, the stock ones as `client_settings.python.default_http_limits`
   * overrides them. The default timeout is a whole number of seconds as O writes it (`timeout=60`,
   * `O _constants.py:8@b90fe1f`), so the read-timeout header says `60`.
   */
  private renderConstants(model: ISdkModel): string {
    const { timeoutMs, retryPolicy } = model.client;
    return [
      'import httpx',
      '',
      'RAW_RESPONSE_HEADER = "X-Stainless-Raw-Response"',
      'OVERRIDE_CAST_TO_HEADER = "____stainless_override_cast_to"',
      '',
      ...this.renderTimeoutComment(timeoutMs),
      `DEFAULT_TIMEOUT = httpx.Timeout(timeout=${timeoutMs / 1000}, connect=${this.toFloat(connectTimeoutSeconds)})`,
      `DEFAULT_MAX_RETRIES = ${retryPolicy.maxRetries}`,
      `DEFAULT_CONNECTION_LIMITS = ${this.renderConnectionLimits(model.pythonTarget?.defaultHttpLimits)}`,
      `INITIAL_RETRY_DELAY = ${this.toSeconds(retryPolicy.initialDelayMs)}`,
      `MAX_RETRY_DELAY = ${this.toSeconds(retryPolicy.maxDelayMs)}`,
      '',
    ].join('\n');
  }

  /**
   * The comment above the default timeout: written only in the wordings the references show, `1 minute`
   * over 60 s (`I _constants.py:7@12b6674`, `O _constants.py:7@b90fe1f`) and `10 minutes` over 600 s
   * (`A _constants.py:8@40155da`, openai-python 2.54.0 `_constants.py:8`). Any other timeout has no
   * sourced wording, so it gets no comment.
   */
  private renderTimeoutComment(timeoutMs: number): string[] {
    const wording = observedTimeoutComments.get(timeoutMs);
    return wording === undefined ? [] : [`# default timeout is ${wording}`];
  }

  /**
   * The `httpx.Limits` call: each limit the config sets, else the stock value. `keepalive_expiry`
   * has no stock value in I or O, so it is written only when the config sets it, as a number
   * (its Python spelling, `5` or `5.0`, is UNCONFIRMED).
   */
  private renderConnectionLimits(limits: IPythonHttpLimitsModel = {}): string {
    const arguments_ = [
      `max_connections=${limits.maxConnections ?? stockMaxConnections}`,
      `max_keepalive_connections=${limits.maxKeepaliveConnections ?? stockMaxKeepaliveConnections}`,
      ...(limits.keepaliveExpiry === undefined
        ? []
        : [`keepalive_expiry=${limits.keepaliveExpiry}`]),
    ];
    return `httpx.Limits(${arguments_.join(', ')})`;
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
