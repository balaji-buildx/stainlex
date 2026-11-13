import type { IClientModel, IClientOptionModel } from '@stainlex/sdk-model';

import type { IClientFlavour } from '../interfaces/i-client-flavour.js';
import type { ClientEnvironmentService } from './client-environment.service.js';
import type { ClientHeadersService } from './client-headers.service.js';
import type { ClientSecurityService } from './client-security.service.js';

/**
 * Writes a generated client class's `__init__`: the keyword-only arguments, the credential reads and
 * the call to the runtime's base client.
 *
 * @remarks
 * The shape is the observed one for the sync and the async class alike (`I _client.py:48-96,246-294@12b6674`):
 * - each credential option, then `environment` when the config names two or more environments
 *   (`L _client.py:145-148@a345491`), then `base_url`, `timeout`, `max_retries`, `default_headers`,
 *   `default_query`, `http_client` and the private `_strict_response_validation`;
 * - a credential read from its argument, else its environment variable, else the package's own error
 *   (`I _client.py:73-80@12b6674`), with the observed message; an optional one is left `None`
 *   instead (`A _client.py:92-98@40155da`);
 * - the base URL's resolution (`ClientEnvironmentService`), then `<PREFIX>_CUSTOM_HEADERS` and, after
 *   the base constructor, the idempotency header (`ClientHeadersService`);
 * - the arguments passed on to the base client, which requires `_strict_response_validation`
 *   (`I _client.py:88-96@12b6674`).
 */
export class ClientConstructorService {
  /**
   * @param clientEnvironmentService - writes the base URL's resolution and the `environment` type.
   * @param clientSecurityService - writes the creation of the OAuth2 token manager.
   * @param clientHeadersService - writes the custom headers variable and the idempotency header.
   */
  constructor(
    private readonly clientEnvironmentService: ClientEnvironmentService,
    private readonly clientSecurityService: ClientSecurityService,
    private readonly clientHeadersService: ClientHeadersService,
  ) {}

  /**
   * Builds the constructor.
   *
   * @param client - the client model.
   * @param flavour - the class's side of the wire.
   * @returns the lines, indented as a class member.
   */
  renderConstructor(client: IClientModel, flavour: IClientFlavour): string[] {
    return [
      '    def __init__(',
      '        self,',
      '        *,',
      ...this.renderArguments(client, flavour),
      '    ) -> None:',
      ...this.renderDocstring(client, flavour),
      ...client.options.flatMap((option) => this.renderCredentialRead(client, option)),
      ...this.clientEnvironmentService.renderBaseUrlResolution(client),
      ...this.clientHeadersService.renderCustomHeadersRead(client),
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
      ...this.clientHeadersService.renderIdempotencyHeader(client),
      ...this.clientSecurityService.renderTokenManagerSetup(client, flavour),
    ];
  }

  /** The keyword-only arguments, with the comments that explain `http_client` and the private flag. */
  private renderArguments(client: IClientModel, flavour: IClientFlavour): string[] {
    const hasNamedEnvironments = this.clientEnvironmentService.hasNamedEnvironments(client);
    return [
      ...client.options.map((option) => `        ${option.name}: str | None = None,`),
      ...(hasNamedEnvironments
        ? [
            `        environment: ${this.clientEnvironmentService.renderEnvironmentLiteral(client)} | NotGiven = not_given,`,
          ]
        : []),
      hasNamedEnvironments
        ? '        base_url: str | httpx.URL | None | NotGiven = not_given,'
        : '        base_url: str | httpx.URL | None = None,',
      '        timeout: float | Timeout | None | NotGiven = not_given,',
      '        max_retries: int = DEFAULT_MAX_RETRIES,',
      '        default_headers: Mapping[str, str] | None = None,',
      '        default_query: Mapping[str, object] | None = None,',
      '        # Configure a custom httpx client.',
      `        # \`${flavour.defaultHttpClientClass}\` keeps the default \`limits\`, \`timeout\` and \`follow_redirects\`.`,
      `        # See the [httpx documentation](https://www.python-httpx.org/api/#${flavour.httpxDocumentationAnchor}) for more details.`,
      `        http_client: ${flavour.httpClientType} | None = None,`,
      '        # Enable or disable schema validation for data returned by the API.',
      '        # When enabled, an error APIResponseValidationError is raised',
      '        # if the API responds with invalid data for the expected schema.',
      '        # This parameter may be removed or changed in the future.',
      '        _strict_response_validation: bool = False,',
    ];
  }

  /** The docstring: what the class is, and which arguments its environment variables fill. */
  private renderDocstring(client: IClientModel, flavour: IClientFlavour): string[] {
    const variableOptions = client.options.filter(
      ({ environmentVariable }) => environmentVariable !== null,
    );
    const title = `Construct a new ${flavour.docstringAdjective} ${flavour.classNamePrefix}${client.className} client instance.`;
    const [only] = variableOptions;
    // The one-line docstring of a client that reads no variable has no cited source: UNCONFIRMED.
    if (only === undefined) {
      return [`        """${title}"""`];
    }
    if (variableOptions.length === 1) {
      return [
        `        """${title}`,
        '',
        `        This automatically infers the \`${only.name}\` argument from the \`${only.environmentVariable}\` environment variable if it is not provided.`,
        '        """',
      ];
    }
    return [
      `        """${title}`,
      '',
      '        This automatically infers the following arguments from their corresponding environment variables if they are not provided:',
      ...variableOptions.map(
        ({ name, environmentVariable }) => `        - \`${name}\` from \`${environmentVariable}\``,
      ),
      '        """',
    ];
  }

  /** Reads one required credential from its argument, else its environment variable, else raises. */
  private renderCredentialRead(client: IClientModel, option: IClientOptionModel): string[] {
    const variable = option.environmentVariable;
    const source =
      variable === null
        ? `by passing ${option.name} to the client`
        : `either by passing ${option.name} to the client or by setting the ${variable} environment variable`;
    return [
      ...(variable === null
        ? []
        : [
            `        if ${option.name} is None:`,
            `            ${option.name} = os.environ.get(${JSON.stringify(variable)})`,
          ]),
      ...(option.isRequired
        ? [
            `        if ${option.name} is None:`,
            '            raise ' +
              `${client.className}Error(\n                ${JSON.stringify(`The ${option.name} client option must be set ${source}`)}\n            )`,
          ]
        : []),
      `        self.${option.name} = ${option.name}`,
      '',
    ];
  }
}
