import { type IClientModel, OptionTransportLocation } from '@stainlex/sdk-model';

import {
  authorizationHeaderName,
  resolveSchemeHeaderName,
} from '../constants/auth-scheme-shapes.constant.js';
import type { IClientFlavour } from '../interfaces/i-client-flavour.js';
import type { ClientAuthService } from './client-auth.service.js';

/**
 * Writes what a generated client class does about request headers besides its credentials:
 * `default_headers`, the `<PREFIX>_CUSTOM_HEADERS` variable, the idempotency header, `omit_stainless_headers` and the names
 * its logs redact.
 *
 * @remarks
 * - `<PREFIX>_CUSTOM_HEADERS` is read in the constructor, one `Name: value` per line, the
 *   `default_headers` argument winning (`O _client.py:158-166,520-528@b90fe1f`,
 *   `L _client.py:211-218,647-654@a345491`).
 * - The idempotency header is set on the client after the base constructor. The base client declares
 *   the attribute and sends a key under it (`O _base_client.py:391,443-446@b90fe1f`), and I, O, L and A
 *   all leave it `None`, so where an SDK that sends the header sets it is UNCONFIRMED.
 * - `omit_stainless_headers` has no Python source. It is a class attribute the base client reads to
 *   send none of the `X-Stainless-*` headers; the client's own `X-Stainless-Async` is left out too
 *   (F18 contract 10, UNCONFIRMED for Python). The `User-Agent` stays.
 * - Credentials are redacted in logs (F18 contract 8): `Authorization` and the cookie headers always,
 *   and the header and query names the SDK's schemes send a key in, which the client registers with
 *   the runtime's log filter when it is imported.
 */
export class ClientHeadersService {
  /**
   * @param clientAuthService - lists the headers and query keys the schemes write.
   */
  constructor(private readonly clientAuthService: ClientAuthService) {}

  /**
   * Writes the read of `<PREFIX>_CUSTOM_HEADERS`, in the constructor before the base constructor.
   *
   * @param client - the client model.
   * @returns the lines, indented as a constructor statement.
   */
  renderCustomHeadersRead(client: IClientModel): string[] {
    return [
      `        custom_headers_env = os.environ.get(${JSON.stringify(`${client.environmentVariablePrefix}_CUSTOM_HEADERS`)})`,
      '        if custom_headers_env is not None:',
      '            parsed: dict[str, str] = {}',
      '            for line in custom_headers_env.split("\\n"):',
      '                colon = line.find(":")',
      '                if colon >= 0:',
      '                    parsed[line[:colon].strip()] = line[colon + 1 :].strip()',
      '            default_headers = {**parsed, **(default_headers if is_mapping_t(default_headers) else {})}',
      '',
    ];
  }

  /**
   * Writes the idempotency header's name onto the client, in the constructor after the base one.
   *
   * @param client - the client model.
   * @returns the lines, or none without `client_settings.idempotency.header`.
   */
  renderIdempotencyHeader(client: IClientModel): string[] {
    return client.idempotencyHeader === null
      ? []
      : [`        self._idempotency_header = ${JSON.stringify(client.idempotencyHeader)}`, ''];
  }

  /**
   * Writes the `default_headers` property: the base headers, then `X-Stainless-Async`
   * (`I _client.py:150-155@12b6674`), left out under `omit_stainless_headers`; then each
   * `client_settings.default_headers` entry, a fixed value (`A _client.py:176-182@40155da`); then each
   * option `send_in_header` sends, an optional one only while it is set
   * (`P _client.py:537-544@5e36cd3`, openai-python v2.53.0); then the caller's own. No pinned SDK has both a fixed header
   * and an option's, so their order is UNCONFIRMED, as is a required option's plain `self.x`.
   *
   * @param client - the client model.
   * @param flavour - the class's side of the wire.
   * @returns the lines, indented as a class member.
   */
  renderDefaultHeaders(client: IClientModel, flavour: IClientFlavour): string[] {
    const optionEntries = client.options.flatMap(({ name, transport, isRequired }) => {
      if (transport?.location !== OptionTransportLocation.header) {
        return [];
      }
      const value = isRequired
        ? `self.${name}`
        : `self.${name} if self.${name} is not None else Omit()`;
      return [`            ${JSON.stringify(transport.name)}: ${value},`];
    });
    return [
      '    @property',
      '    @override',
      '    def default_headers(self) -> dict[str, str | Omit]:',
      '        return {',
      '            **super().default_headers,',
      ...(client.isStainlessHeadersOmitted
        ? []
        : [`            "X-Stainless-Async": ${flavour.asyncHeaderValue},`]),
      ...client.defaultHeaders.map(
        ({ name, value }) => `            ${JSON.stringify(name)}: ${JSON.stringify(value)},`,
      ),
      ...optionEntries,
      '            **self._custom_headers,',
      '        }',
      '',
    ];
  }

  /**
   * Writes the class attribute that turns the `X-Stainless-*` headers off.
   *
   * @param client - the client model.
   * @returns the lines, or none unless `client_settings.omit_stainless_headers` is on.
   */
  renderOmittedHeadersAttribute(client: IClientModel): string[] {
    return client.isStainlessHeadersOmitted ? ['    _omit_stainless_headers = True'] : [];
  }

  /**
   * Writes the import of the log filter's registration.
   *
   * @param client - the client model.
   * @returns the line, or none when the schemes send no key outside `Authorization`.
   */
  renderPackageImports(client: IClientModel): string[] {
    return this.hasRedactedNames(client)
      ? ['from ._utils._logs import register_credential_names']
      : [];
  }

  /**
   * Writes the registration of the header and query names the schemes send a key in.
   *
   * @param client - the client model.
   * @returns the lines, or none when the schemes send no key outside `Authorization`.
   */
  renderCredentialNames(client: IClientModel): string[] {
    if (!this.hasRedactedNames(client)) {
      return [];
    }
    const headers = this.listKeyHeaderNames(client);
    const queries = this.listKeyQueryNames(client);
    return [
      `register_credential_names(headers=${JSON.stringify(headers)}, queries=${JSON.stringify(queries)})`,
      '',
      '',
    ];
  }

  /** Whether any scheme sends its key in a header other than `Authorization`, or in the query. */
  private hasRedactedNames(client: IClientModel): boolean {
    return this.listKeyHeaderNames(client).length + this.listKeyQueryNames(client).length > 0;
  }

  /** The headers of the schemes that are not `Authorization`, which the filter redacts already. */
  private listKeyHeaderNames(client: IClientModel): string[] {
    return this.clientAuthService
      .listHeaderSchemes(client)
      .flatMap(({ scheme }) => resolveSchemeHeaderName(scheme) ?? [])
      .filter((name) => name.toLowerCase() !== authorizationHeaderName.toLowerCase());
  }

  /** The query keys of the schemes that send one. */
  private listKeyQueryNames(client: IClientModel): string[] {
    return this.clientAuthService
      .listQuerySchemes(client)
      .flatMap(({ scheme }) => scheme.apiKeyName ?? []);
  }
}
