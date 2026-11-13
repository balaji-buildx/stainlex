import type { IClientOptionModel, ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile, IWrittenResource } from '@stainlex/writer-kit';

import type { PythonLayoutService } from './python-layout.service.js';

/** The status errors the client maps a status to, in the stock mapper's order (`I _client.py:209-237@12b6674`). */
const statusErrorClasses: ReadonlyArray<[number, string]> = [
  [400, 'BadRequestError'],
  [401, 'AuthenticationError'],
  [403, 'PermissionDeniedError'],
  [404, 'NotFoundError'],
  [409, 'ConflictError'],
  [422, 'UnprocessableEntityError'],
  [429, 'RateLimitError'],
];

/**
 * Writes the Python skeleton's `_client.py`: the synchronous client class and its `Client` alias.
 *
 * @remarks
 * The shape is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 3), reduced to what the skeleton writes:
 * - keyword-only constructor arguments: each credential option, `base_url`, `timeout`,
 *   `max_retries`, `default_headers`, `default_query` and `http_client`, with `timeout` typed
 *   `float | Timeout | None | NotGiven` (`O _client.py:123@b90fe1f`), and the private
 *   `_strict_response_validation`, `False` by default, passed on to the base client, which requires
 *   it (`O _client.py:139,175@b90fe1f`);
 * - a credential read from its argument, else its environment variable, and a missing one raising
 *   the package's own error at construction (`I _client.py:76-80@12b6674`);
 * - the base URL's hard-coded fallback, the one environment's URL (`I _client.py:86@12b6674`);
 * - each resource as a `cached_property` that imports its class in its body;
 * - `auth_headers` giving `Authorization: Bearer <key>` (`I _client.py:146@12b6674`);
 * - `_make_status_error`, the stock mapper (part 2, topic 9);
 * - the `Client` alias at the end (`I _client.py:588-590@12b6674`).
 *
 * Not written yet (M5): the async client, `with_options`, the raw and streaming response wrappers,
 * the platform headers and a base-URL environment variable, whose prefix's source is UNCONFIRMED
 * (part 1, UNCONFIRMED item 9).
 */
export class ClientFileService {
  /**
   * @param pythonLayoutService - names the package.
   */
  constructor(private readonly pythonLayoutService: PythonLayoutService) {}

  /**
   * Builds `_client.py`.
   *
   * @param model - the SDK model, inside the skeleton's scope.
   * @param resources - the written resources.
   * @returns the file, unformatted and without its header.
   */
  buildClientFile(model: ISdkModel, resources: readonly IWrittenResource[]): IOutputFile {
    const packageName = this.pythonLayoutService.requirePackageName(model);
    const { className, options } = model.client;
    const content = [
      'from __future__ import annotations',
      '',
      'import os',
      'from typing import TYPE_CHECKING, Dict, Mapping, Optional, Union',
      'from functools import cached_property',
      '',
      'import httpx',
      '',
      'from ._types import Timeout, NotGiven, not_given',
      'from ._version import __version__',
      'from ._constants import DEFAULT_MAX_RETRIES',
      `from ._exceptions import APIStatusError, ${className}Error, InternalServerError, ${statusErrorClasses.map(([, name]) => name).join(', ')}`,
      'from ._base_client import SyncAPIClient',
      '',
      'if TYPE_CHECKING:',
      ...resources.map(
        ({ resource, className: resourceClass }) =>
          `    from .resources.${resource.name} import ${resourceClass}`,
      ),
      '',
      `__all__ = [${JSON.stringify(className)}, "Client"]`,
      '',
      '',
      `class ${className}(SyncAPIClient):`,
      ...options.map((option) => `    ${option.name}: str`),
      '',
      ...this.renderConstructor(model),
      ...resources.flatMap((resource) => this.renderResourceProperty(resource)),
      ...this.renderAuthHeaders(options),
      ...this.renderStatusErrorMapper(),
      '',
      `Client = ${className}`,
      '',
    ].join('\n');
    return { path: `src/${packageName}/_client.py`, content };
  }

  /** The constructor: credentials, then the base URL fallback, then the base client. */
  private renderConstructor(model: ISdkModel): string[] {
    const { className, options, environments } = model.client;
    const [environment] = environments;
    return [
      '    def __init__(',
      '        self,',
      '        *,',
      ...options.map((option) => `        ${option.name}: Optional[str] = None,`),
      '        base_url: Union[str, httpx.URL, None] = None,',
      '        timeout: float | Timeout | None | NotGiven = not_given,',
      '        max_retries: int = DEFAULT_MAX_RETRIES,',
      '        default_headers: Optional[Mapping[str, str]] = None,',
      '        default_query: Optional[Mapping[str, object]] = None,',
      '        http_client: Optional[httpx.Client] = None,',
      '        _strict_response_validation: bool = False,',
      '    ) -> None:',
      `        """Builds the client. An option not given falls back to its environment variable, else its default."""`,
      ...options.flatMap((option) => this.renderCredentialRead(className, option)),
      '        if base_url is None:',
      `            base_url = ${JSON.stringify(environment?.baseUrl ?? '')}`,
      '',
      '        super().__init__(',
      '            version=__version__,',
      '            base_url=base_url,',
      '            max_retries=max_retries,',
      '            timeout=timeout,',
      '            http_client=http_client,',
      '            custom_headers=default_headers,',
      '            custom_query=default_query,',
      '            _strict_response_validation=_strict_response_validation,',
      '        )',
      '',
    ];
  }

  /** Reads one required credential from its argument, else its environment variable, else raises. */
  private renderCredentialRead(className: string, option: IClientOptionModel): string[] {
    const variable = option.environmentVariable;
    const source = variable === null ? 'the argument' : `the argument or ${variable}`;
    return [
      ...(variable === null
        ? []
        : [
            `        if ${option.name} is None:`,
            `            ${option.name} = os.environ.get(${JSON.stringify(variable)})`,
          ]),
      `        if ${option.name} is None:`,
      `            raise ${className}Error(${JSON.stringify(`The ${option.name} client option must be set, by ${source}.`)})`,
      `        self.${option.name} = ${option.name}`,
      '',
    ];
  }

  /** One resource, built from the client on first use and imported in the property's body. */
  private renderResourceProperty({ resource, className }: IWrittenResource): string[] {
    return [
      '    @cached_property',
      `    def ${resource.name}(self) -> ${className}:`,
      `        from .resources.${resource.name} import ${className}`,
      '',
      `        return ${className}(self)`,
      '',
    ];
  }

  /** The bearer credentials, one `Authorization` header (the skeleton writes one scheme's token). */
  private renderAuthHeaders(options: readonly IClientOptionModel[]): string[] {
    const [option] = options;
    const headers =
      option === undefined ? '{}' : `{"Authorization": f"Bearer {self.${option.name}}"}`;
    return [
      '    @property',
      '    def auth_headers(self) -> Dict[str, str]:',
      `        return ${headers}`,
      '',
    ];
  }

  /** The stock status mapper: one class per listed status, `InternalServerError` from 500. */
  private renderStatusErrorMapper(): string[] {
    return [
      '    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:',
      ...statusErrorClasses.flatMap(([status, name]) => [
        `        if response.status_code == ${status}:`,
        `            return ${name}(err_msg, response=response, body=body)`,
      ]),
      '        if response.status_code >= 500:',
      '            return InternalServerError(err_msg, response=response, body=body)',
      '        return APIStatusError(err_msg, response=response, body=body)',
    ];
  }
}
