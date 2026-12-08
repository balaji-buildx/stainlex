import type { IClientModel } from '@stainlex/sdk-model';

import type { IClientFlavour } from '../interfaces/i-client-flavour.js';
import type { ClientEnvironmentService } from './client-environment.service.js';

/**
 * The body's first half: the two mutual-exclusion checks, then the headers and query the copy
 * carries (`I _client.py:175-191@12b6674`).
 */
const mergedMappingLines: readonly string[] = [
  '        if default_headers is not None and set_default_headers is not None:',
  '            raise ValueError("The `default_headers` and `set_default_headers` arguments are mutually exclusive")',
  '',
  '        if default_query is not None and set_default_query is not None:',
  '            raise ValueError("The `default_query` and `set_default_query` arguments are mutually exclusive")',
  '',
  '        headers = self._custom_headers',
  '        if default_headers is not None:',
  '            headers = {**headers, **default_headers}',
  '        elif set_default_headers is not None:',
  '            headers = set_default_headers',
  '',
  '        params = self._custom_query',
  '        if default_query is not None:',
  '            params = {**params, **default_query}',
  '        elif set_default_query is not None:',
  '            params = set_default_query',
  '',
];

/**
 * Writes a generated client class's `copy` and its `with_options` alias.
 *
 * @remarks
 * The shape is the observed one (`I _client.py:157-205,355-403@12b6674`, `L _client.py:464-515@a345491`):
 * - the constructor's options, each `None` to keep the client's own, plus `environment` for a client
 *   with named environments, `set_default_headers` and `set_default_query`, and `_extra_kwargs`;
 * - a `set_*` argument and its `default_*` partner are mutually exclusive and raise `ValueError`
 *   (`I _client.py:175,178@12b6674`), so a `default_*` argument adds to the client's own and a `set_*`
 *   argument replaces them;
 * - a value falls back with `x or self.x`, a timeout and `max_retries` with `NotGiven`, and the
 *   `http_client` is reused, so copies share one connection pool (`I _client.py:192@12b6674`);
 * - `with_options = copy`, so `client.with_options(timeout=10).cards.retrieve(...)` reads well.
 */
export class ClientCopyService {
  /**
   * @param clientEnvironmentService - writes the type of the `environment` argument.
   */
  constructor(private readonly clientEnvironmentService: ClientEnvironmentService) {}

  /**
   * Builds `copy` and the `with_options` alias.
   *
   * @param client - the client model.
   * @param flavour - the class's side of the wire.
   * @returns the lines, indented as class members.
   */
  renderCopy(client: IClientModel, flavour: IClientFlavour): string[] {
    const hasNamedEnvironments = this.clientEnvironmentService.hasNamedEnvironments(client);
    return [
      '    def copy(',
      '        self,',
      '        *,',
      ...client.options.map((option) => `        ${option.name}: str | None = None,`),
      ...(hasNamedEnvironments
        ? [
            `        environment: ${this.clientEnvironmentService.renderEnvironmentLiteral(client)} | None = None,`,
          ]
        : []),
      '        base_url: str | httpx.URL | None = None,',
      '        timeout: float | Timeout | None | NotGiven = not_given,',
      `        http_client: ${flavour.httpClientType} | None = None,`,
      '        max_retries: int | NotGiven = not_given,',
      '        default_headers: Mapping[str, str] | None = None,',
      '        set_default_headers: Mapping[str, str] | None = None,',
      '        default_query: Mapping[str, object] | None = None,',
      '        set_default_query: Mapping[str, object] | None = None,',
      '        _extra_kwargs: Mapping[str, Any] = {},',
      '    ) -> Self:',
      '        """',
      '        Create a new client instance re-using the same options given to the current client with optional overriding.',
      '        """',
      ...mergedMappingLines,
      '        http_client = http_client or self._client',
      '        return self.__class__(',
      ...client.options.map(({ name }) => `            ${name}=${name} or self.${name},`),
      '            base_url=base_url or self.base_url,',
      ...(hasNamedEnvironments
        ? ['            environment=environment or self._environment,']
        : []),
      '            timeout=self.timeout if isinstance(timeout, NotGiven) else timeout,',
      '            http_client=http_client,',
      '            max_retries=max_retries if is_given(max_retries) else self.max_retries,',
      '            default_headers=headers,',
      '            default_query=params,',
      '            **_extra_kwargs,',
      '        )',
      '',
      '    # Alias for `copy` for nicer inline usage, e.g.',
      '    # client.with_options(timeout=10).foo.create(...)',
      '    with_options = copy',
      '',
    ];
  }
}
