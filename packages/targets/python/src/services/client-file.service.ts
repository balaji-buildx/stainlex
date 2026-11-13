import { ArrayFormat, type IClientModel, type ISdkModel } from '@stainlex/sdk-model';
import type { IOutputFile, IWrittenResource } from '@stainlex/writer-kit';

import { asyncClientFlavour, syncClientFlavour } from '../constants/client-flavours.constant.js';
import { clientWrapperKinds } from '../constants/client-wrapper-kinds.constant.js';
import type { IClientFileParts } from '../interfaces/i-client-file-parts.js';
import type { IClientFlavour } from '../interfaces/i-client-flavour.js';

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
 * Writes the Python skeleton's `_client.py`: the synchronous client class, its async twin and their
 * `Client` and `AsyncClient` aliases.
 *
 * @remarks
 * The shape is the observed one (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 3; `I _client.py@12b6674`), the two classes written from one renderer:
 * - a constructor (`ClientConstructorService`) and `copy` with its `with_options` alias
 *   (`ClientCopyService`), and the base URL's resolution (`ClientEnvironmentService`);
 * - each resource as a `cached_property` that imports its class in its body, the async class
 *   giving the resource's async twin (`I _client.py:99-127,297-325@12b6674`);
 * - the `qs` property, the query format of every request: the SDK model's `query_settings`
 *   (`I _client.py:138-140@12b6674`);
 * - the credentials (`ClientAuthService`: `auth_headers`, the query key, `_validate_headers`) and what
 *   each request does about them (`ClientSecurityService`: per-endpoint selection, the OAuth2
 *   token and its replay), with `default_headers` adding `X-Stainless-Async`
 *   (`I _client.py:150-155@12b6674`);
 * - `_make_status_error`, the stock mapper (part 2, topic 9);
 * - the aliases at the end (`I _client.py:588-590@12b6674`).
 *
 * - `with_raw_response` and `with_streaming_response`, and the four wrapper classes behind them
 *   (`ClientWrapperService`).
 *
 * - `_omit_stainless_headers` for `omit_stainless_headers`, and the credential names its logs redact
 *   (`ClientHeadersService`).
 */
export class ClientFileService {
  /**
   * @param parts - the layout and naming, and the writers of the constructor, `copy` and the base URL.
   */
  constructor(private readonly parts: IClientFileParts) {}

  /**
   * Builds `_client.py`.
   *
   * @param model - the SDK model, inside the skeleton's scope.
   * @param resources - the written resources.
   * @returns the file, unformatted and without its header.
   */
  buildClientFile(model: ISdkModel, resources: readonly IWrittenResource[]): IOutputFile {
    const packageName = this.parts.pythonLayoutService.requirePackageName(model);
    const { client } = model;
    const content = [
      ...this.renderImports(model, resources),
      ...this.renderEnvironments(client),
      ...this.parts.clientSecurityService.renderModuleConstants(client),
      ...this.parts.clientHeadersService.renderCredentialNames(client),
      ...[syncClientFlavour, asyncClientFlavour].flatMap((flavour) =>
        this.renderClientClass(model, resources, flavour),
      ),
      ...clientWrapperKinds.flatMap((kind) =>
        [syncClientFlavour, asyncClientFlavour].flatMap((flavour) =>
          this.parts.clientWrapperService.renderWrapperClass(model, resources, flavour, kind),
        ),
      ),
      `Client = ${client.className}`,
      '',
      `AsyncClient = Async${client.className}`,
      '',
    ].join('\n');
    return { path: `src/${packageName}/_client.py`, content };
  }

  /** The imports, the resources' classes under `TYPE_CHECKING`, and `__all__`. */
  private renderImports(model: ISdkModel, resources: readonly IWrittenResource[]): string[] {
    const { client } = model;
    const { className } = client;
    const {
      clientAuthService,
      clientEnvironmentService,
      clientHeadersService,
      clientSecurityService,
    } = this.parts;
    const hasNamedEnvironments = clientEnvironmentService.hasNamedEnvironments(model.client);
    const exportedNames = [
      ...(hasNamedEnvironments ? ['ENVIRONMENTS'] : []),
      'Timeout',
      'Transport',
      'ProxiesTypes',
      'RequestOptions',
      className,
      `Async${className}`,
      'Client',
      'AsyncClient',
    ];
    return [
      'from __future__ import annotations',
      '',
      ...this.renderStandardImports(client),
      `from typing import TYPE_CHECKING, Any, ${hasNamedEnvironments ? 'Dict, Literal, ' : ''}Mapping`,
      'from typing_extensions import Self, override',
      '',
      'import httpx',
      '',
      'from ._qs import Querystring',
      `from ._types import Omit, ${clientAuthService.hasHeaderValidation(client) ? 'Headers, ' : ''}Timeout, NotGiven, Transport, ProxiesTypes, RequestOptions, not_given`,
      `from ._utils import ${model.multipartSettings.arrayFormat === ArrayFormat.brackets ? '' : 'is_list, '}is_given, is_mapping_t, get_async_library`,
      'from ._compat import cached_property',
      'from ._version import __version__',
      'from ._constants import DEFAULT_MAX_RETRIES',
      `from ._exceptions import APIStatusError, ${className}Error, InternalServerError, ${statusErrorClasses.map(([, name]) => name).join(', ')}`,
      ...clientSecurityService.renderPackageImports(client),
      ...clientHeadersService.renderPackageImports(client),
      'from ._streaming import Stream as Stream, AsyncStream as AsyncStream',
      'from ._base_client import SyncAPIClient, AsyncAPIClient',
      '',
      ...this.renderTypeCheckingImports(model, resources),
      '',
      `__all__ = [${exportedNames.map((name) => JSON.stringify(name)).join(', ')}]`,
      '',
      '',
    ];
  }

  /** The standard library imports: `os`, and `base64` for basic credentials. */
  private renderStandardImports(client: IClientModel): string[] {
    return ['os', ...this.parts.clientAuthService.listStandardModules(client)]
      .sort()
      .map((module) => `import ${module}`);
  }

  /**
   * The resources' classes, imported for the type checker only: the `resources` names, then each
   * class (`L _client.py:84@a345491`), the webhooks resources' after the HTTP ones.
   */
  private renderTypeCheckingImports(
    model: ISdkModel,
    resources: readonly IWrittenResource[],
  ): string[] {
    const { pythonLayoutService, pythonNamingService } = this.parts;
    return [
      'if TYPE_CHECKING:',
      ...(resources.length === 0
        ? []
        : [
            `    from .resources import ${resources.map(({ resource }) => resource.name).join(', ')}`,
          ]),
      ...[...resources, ...pythonLayoutService.listWebhookResources(model)].map(
        ({ resource, className: resourceClass }) => {
          const asyncClass = pythonNamingService.toAsyncResourceClassName(
            resource.name,
            model.casing,
          );
          return `    from .resources.${resource.name} import ${resourceClass}, ${asyncClass}`;
        },
      ),
    ];
  }

  /** The `ENVIRONMENTS` map and its lookup, for a client with named environments. */
  private renderEnvironments(client: IClientModel): string[] {
    const { clientEnvironmentService } = this.parts;
    return clientEnvironmentService.hasNamedEnvironments(client)
      ? [...clientEnvironmentService.renderEnvironmentsMap(client), '', '']
      : [];
  }

  /** One client class: the options, the constructor, the resources, the properties, `copy`, the mapper. */
  private renderClientClass(
    model: ISdkModel,
    resources: readonly IWrittenResource[],
    flavour: IClientFlavour,
  ): string[] {
    const { client } = model;
    const {
      clientAuthService,
      clientConstructorService,
      clientCopyService,
      clientEnvironmentService,
      clientHeadersService,
      clientSecurityService,
    } = this.parts;
    const environmentAttribute = clientEnvironmentService.hasNamedEnvironments(client)
      ? [
          `    _environment: ${clientEnvironmentService.renderEnvironmentLiteral(client)} | NotGiven`,
        ]
      : [];
    return [
      `class ${flavour.classNamePrefix}${client.className}(${flavour.baseClass}):`,
      ...client.options.map(
        (option) => `    ${option.name}: ${option.isRequired ? 'str' : 'str | None'}`,
      ),
      ...environmentAttribute,
      ...clientHeadersService.renderOmittedHeadersAttribute(client),
      '',
      ...clientConstructorService.renderConstructor(client, flavour),
      ...[...resources, ...this.parts.pythonLayoutService.listWebhookResources(model)].flatMap(
        (resource) => this.renderResourceProperty(model, resource, flavour),
      ),
      ...this.parts.clientWrapperService.renderWithProperties(model, flavour),
      ...this.renderQs(model),
      ...this.renderMultipartArrayFormat(model),
      ...clientAuthService.renderAuthHeaders(client),
      ...this.renderDefaultHeaders(client, flavour),
      ...clientAuthService.renderDefaultQuery(client),
      ...clientAuthService.renderValidateHeaders(client),
      ...clientSecurityService.renderMembers(client, flavour),
      ...clientCopyService.renderCopy(client, flavour),
      ...this.renderStatusErrorMapper(),
      '',
      '',
    ];
  }

  /** One resource, built from the client on first use and imported in the property's body. */
  private renderResourceProperty(
    model: ISdkModel,
    { resource, className }: IWrittenResource,
    flavour: IClientFlavour,
  ): string[] {
    const resourceClass = flavour.isAsync
      ? this.parts.pythonNamingService.toAsyncResourceClassName(resource.name, model.casing)
      : className;
    return [
      '    @cached_property',
      `    def ${resource.name}(self) -> ${resourceClass}:`,
      `        from .resources.${resource.name} import ${resourceClass}`,
      '',
      `        return ${resourceClass}(self)`,
      '',
    ];
  }

  /** The query format of every request, from `query_settings` (`IQuerySettingsModel`). */
  private renderQs({ querySettings }: ISdkModel): string[] {
    const arrayFormat = JSON.stringify(querySettings.arrayFormat);
    const nestedFormat = JSON.stringify(querySettings.nestedFormat);
    return [
      '    @property',
      '    @override',
      '    def qs(self) -> Querystring:',
      `        return Querystring(array_format=${arrayFormat}, nested_format=${nestedFormat})`,
      '',
    ];
  }

  /**
   * The form fields of a multipart body, written in the SDK's `multipart_settings.array_format`, only
   * when that is not the `brackets` the base client's `_serialize_multipartform` fixes
   * (`OA _base_client.py:629-634@03b3ec4`). UNCONFIRMED: no pinned SDK sets it, and the override
   * repeats the base method's loop with the format changed; the files' half is
   * `extract_files(array_format=)` (`OA _utils/_utils.py:41-47@03b3ec4`).
   */
  private renderMultipartArrayFormat({ multipartSettings }: ISdkModel): string[] {
    if (multipartSettings.arrayFormat === ArrayFormat.brackets) {
      return [];
    }
    return [
      '    @override',
      '    def _serialize_multipartform(self, data: Mapping[object, object]) -> dict[str, object]:',
      '        fields: dict[str, object] = {}',
      `        for key, value in self.qs.stringify_items(data, array_format=${JSON.stringify(multipartSettings.arrayFormat)}):  # type: ignore`,
      '            present = fields.get(key)',
      '            if key not in fields:',
      '                fields[key] = value',
      '            elif is_list(present):',
      '                present.append(value)',
      '            else:',
      '                fields[key] = [present, value]',
      '        return fields',
      '',
    ];
  }

  /**
   * The base headers, then `X-Stainless-Async`, then the caller's own (`I _client.py:150-155@12b6674`);
   * without `X-Stainless-Async` under `omit_stainless_headers` (`ClientHeadersService`).
   */
  private renderDefaultHeaders(client: IClientModel, flavour: IClientFlavour): string[] {
    return [
      '    @property',
      '    @override',
      '    def default_headers(self) -> dict[str, str | Omit]:',
      '        return {',
      '            **super().default_headers,',
      ...(client.isStainlessHeadersOmitted
        ? []
        : [`            "X-Stainless-Async": ${flavour.asyncHeaderValue},`]),
      '            **self._custom_headers,',
      '        }',
      '',
    ];
  }

  /** The stock status mapper: one class per listed status, `InternalServerError` from 500. */
  private renderStatusErrorMapper(): string[] {
    return [
      '    @override',
      '    def _make_status_error(self, err_msg: str, *, body: object, response: httpx.Response) -> APIStatusError:',
      ...statusErrorClasses.flatMap(([status, name]) => [
        `        if response.status_code == ${status}:`,
        `            return ${name}(err_msg, response=response, body=body)`,
        '',
      ]),
      '        if response.status_code >= 500:',
      '            return InternalServerError(err_msg, response=response, body=body)',
      '        return APIStatusError(err_msg, response=response, body=body)',
    ];
  }
}
