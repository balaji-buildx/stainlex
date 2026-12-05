import {
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type IHeaderEntryModel,
  type IMethodModel,
  type IParameterModel,
  type ISdkModel,
  isParameterFilledBySdk,
  OptionTransportLocation,
  ParameterLocation,
} from '@stainlex/sdk-model';

import { resolveAcceptMediaType } from '../constants/accept-media-type.constant.js';
import { resolveContentTypeMediaType } from '../constants/content-type-media-type.constant.js';
import { findPathTransportOption } from '../constants/path-transport.constant.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { IRequestEntryContext } from '../interfaces/i-request-entry-context.js';
import type { IRequestFills } from '../interfaces/i-request-fills.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** How the client base reaches its own option fields. */
const clientSelfReference = 'this';

/** The header the client asks for JSON with, first in its own header group. */
const acceptHeaderName = 'Accept';

/**
 * The client group's `User-Agent` entry, keyed as `renderHeaderEntries` keys its map. It is sent
 * whatever `omit_stainless_headers` says (F18 contracts 9 and 10, AN-M2a rows 3 and 8).
 */
const userAgentEntry: readonly [string, string] = [
  'user-agent',
  "'User-Agent': this.getUserAgent(),",
];

/**
 * The entries `omit_stainless_headers` drops: the retry visibility headers and the platform headers,
 * in the reference SDK's order (AN-M2a rows 3, 5 and 8). They read `buildHeaders`' `retryCount` and
 * `options`, so they are written only in that group. The timeout is the call's or its method's,
 * never the client's own (ruling OD-42). `ClientFileService` imports `getPlatformHeaders` only when
 * these entries are written. The platform
 * spread is keyed by a name no header can have (a space is not allowed in one), so a configured
 * header never replaces it; one written after it wins instead, and one before it would not compile
 * (TS2783), because the spread's keys are required.
 */
const stainlessHeaderEntries: ReadonlyArray<readonly [string, string]> = [
  ['x-stainless-retry-count', "'X-Stainless-Retry-Count': String(retryCount),"],
  [
    'x-stainless-timeout',
    "...((options.timeout ?? 0) > 0 ? { 'X-Stainless-Timeout': String(Math.trunc((options.timeout ?? 0) / 1000)) } : {}),",
  ],
  ['platform headers', '...getPlatformHeaders(),'],
];

/** The key of the browser headers' spread in the client group, which no header name can be. */
const browserHeadersKey = 'browser headers';

/**
 * Writes what the client sends on every request besides the caller's own values (F10 contracts 6
 * and 7): `client_settings.default_headers`, and each option's `send_in_header`,
 * `send_as_query_param`, `send_as_body_param` and `send_as_path_param`. It is also the one writer of
 * the client's own header group, so it writes the `User-Agent`, the retry visibility headers and the
 * platform headers there too (F18 contracts 9 and 10, M2a task 32). Unconfirmed name.
 *
 * @remarks
 * Every form is UNCONFIRMED against Stainless (ruling N6, D82), and follows the reference SDK's
 * places for its own fixed values (AN-M2a row 3):
 * - `Accept`, the default headers, then the header options are the client's own header group (a
 *   later one of the same name replaces an earlier one), so the credentials, the `defaultHeaders` option and the call's headers all win
 *   over them (D67);
 * - the query options are `defaultQuery()`, before the `defaultQuery` option, which the call's query
 *   overrides;
 * - a body option is the first property of every object body (JSON, form-urlencoded or multipart),
 *   under the call's own value;
 * - a path option is the value of a path parameter the call leaves out.
 *
 * An option that resolves to `null` sends nothing in any of the four places.
 */
export class OptionTransportService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases option names and writes property keys.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client } = model;
    const queryEntries = this.listTransportOptions(client, OptionTransportLocation.query).map(
      (option) =>
        `${this.renderTransportKey(option)}: ${this.renderOptionRead(option, model.casing, clientSelfReference)}?.toString(),`,
    );
    return [
      { slot: ClientBaseSlot.defaultHeaders, code: this.renderHeaderEntries(model).join('\n') },
      {
        slot: ClientBaseSlot.defaultQuery,
        code:
          queryEntries.length === 0
            ? 'return this._options.defaultQuery;'
            : ['return {', ...queryEntries, '...this._options.defaultQuery,', '};'].join('\n'),
      },
    ];
  }

  /**
   * Writes the entries every object body (JSON, form-urlencoded or multipart) starts with: one per
   * option sent as a body property, `tenant: this._client.tenant ?? undefined`, which the call's own
   * properties follow and override.
   *
   * @param context - the client, how the method reaches it, and the casing.
   * @returns the entries, in option order; empty when no option is sent in the body.
   */
  listBodyDefaults(context: IRequestEntryContext): string[] {
    return this.listTransportOptions(context.client, OptionTransportLocation.body).map(
      (option) =>
        `${this.renderTransportKey(option)}: ${this.renderOptionRead(option, context.casing, context.clientReference)} ?? undefined`,
    );
  }

  /**
   * Writes an object body (JSON, form-urlencoded or multipart: the params object, or the entries the
   * SDK adds) that starts with the options sent as body properties, spread from an object literal of
   * their own:
   * `{ ...{ tenant: … }, ...body }`. The spread lets the caller's object, and an entry the SDK adds,
   * replace a property of the same name without writing one key twice, which strict TypeScript
   * refuses (TS2783, TS1117). A body sent whole is sent as the caller gave it, because it need not
   * be an object (ruling N6, UNCONFIRMED).
   *
   * @param base - the expression of the object the caller's fields are in, or `null` when none is.
   * @param fills - the entries the SDK adds, the body defaults (`listBodyDefaults`) and the local of
   *   a body sent whole.
   * @returns the body's value, or `null` when the body is sent whole or no option is sent in it.
   *
   * @remarks
   * A form body's value then goes through `stringifyQuery`, and a multipart body's through
   * `multipartFormRequestOptions`; both skip an `undefined` property, so an unset option sends
   * nothing. Whether Stainless joins body options to a form or multipart body is UNCONFIRMED.
   */
  renderDefaultedBody(base: string | null, fills: IRequestFills): string | null {
    const isObjectBody = base === null ? fills.body.length > 0 : base !== fills.wholeBodyLocal;
    if (!isObjectBody || fills.bodyDefaults.length === 0) {
      return null;
    }
    const spread = base === null ? [] : [`...${base}`];
    return `{ ${[`...{ ${fills.bodyDefaults.join(', ')} }`, ...spread, ...fills.body].join(', ')} }`;
  }

  /**
   * Writes a resource's default headers into one method's headers object, each `'X-Cards': "1"`,
   * leaving out every name the method writes as a key of its own: its `Content-Type`, its `Accept`
   * and each header constant the SDK fills in, matched case-insensitively. The method's own value
   * then wins, and no key is written twice (TS1117). A header parameter the caller sets is a spread
   * that follows, so it wins when given and the resource's value stays when not (M2a task 27,
   * UNCONFIRMED).
   *
   * @param method - the method.
   * @param resourceHeaders - the headers the method's resource sends.
   * @returns the entries as TypeScript, in resource order.
   */
  renderResourceHeaders(
    method: IMethodModel,
    resourceHeaders: readonly IHeaderEntryModel[],
  ): string[] {
    const ownNames = [
      ...(resolveContentTypeMediaType(method) === null ? [] : ['content-type']),
      ...(resolveAcceptMediaType(method) === null ? [] : ['accept']),
      ...method.parameters
        .filter(
          (parameter) =>
            parameter.location === ParameterLocation.header && isParameterFilledBySdk(parameter),
        )
        .map(({ wireName }) => wireName.toLowerCase()),
    ];
    return resourceHeaders
      .filter(({ name }) => !ownNames.includes(name.toLowerCase()))
      .map(
        ({ name, value }) =>
          `${this.typeScriptNamingService.toPropertyKey(name)}: ${JSON.stringify(value)}`,
      );
  }

  /**
   * Writes the value a path parameter falls back to when the call leaves it out: the option that
   * fills it, `this._client.accountId ?? undefined`.
   *
   * @param parameter - a path parameter.
   * @param context - the client, how the method reaches it, and the casing.
   * @returns the expression, or `null` when no option fills the parameter.
   */
  renderPathFallback(parameter: IParameterModel, context: IRequestEntryContext): string | null {
    const option = findPathTransportOption(parameter, context.client);
    return option === undefined
      ? null
      : `${this.renderOptionRead(option, context.casing, context.clientReference)} ?? undefined`;
  }

  /**
   * Writes the assignment that gives each positional path argument an option fills the option's
   * value when the call leaves it out: `accountID ??= this._client.accountID ?? undefined`. A
   * destructured path field gets the fallback as its binding's default instead.
   *
   * @param positional - the method's positional arguments.
   * @param context - the client, how the method reaches it, and the casing of the locals.
   * @returns the statements, in argument order; none when no option fills one.
   */
  renderPathFallbacks(
    positional: readonly IParameterModel[],
    context: IRequestEntryContext,
  ): string[] {
    return positional.flatMap((parameter) => {
      const fallback = this.renderPathFallback(parameter, context);
      return fallback === null ? [] : [`${this.toLocal(parameter, context)} ??= ${fallback};`];
    });
  }

  /**
   * Writes the checks that throw `<Client>Error` before anything is sent when a path parameter an
   * option fills is given neither by the call nor by the option.
   *
   * @param parameters - the method's parameters.
   * @param context - the client, whose error class is thrown and whose option is named, and the
   *   casing of the locals.
   * @returns the statements, in parameter order; none when no option fills a path parameter.
   */
  renderPathChecks(
    parameters: readonly IParameterModel[],
    context: IRequestEntryContext,
  ): string[] {
    return parameters.flatMap((parameter) => {
      const option = findPathTransportOption(parameter, context.client);
      if (option === undefined) {
        return [];
      }
      const optionName = this.typeScriptNamingService.toOptionName(option, context.casing);
      const message = `The ${parameter.wireName} path parameter is missing; pass it to the call, or set the ${optionName} client option.`;
      return [
        `if (${this.toLocal(parameter, context)} === undefined) {`,
        `throw new Errors.${context.client.className}Error(${JSON.stringify(message)});`,
        '}',
      ];
    });
  }

  /** Names the local that holds a parameter, as `RequestEntryService` does: its SDK name, camelCased. */
  private toLocal(parameter: IParameterModel, context: IRequestEntryContext): string {
    return this.typeScriptNamingService.toParameterName(parameter.name, context.casing);
  }

  /**
   * Writes the client's own header group: `Accept`, the `User-Agent`, the retry visibility headers
   * and the platform headers unless `omit_stainless_headers` drops them, then the config's default
   * headers, then the options sent as headers. A header named again, matched case-insensitively,
   * replaces the earlier entry, so the config can replace `Accept` or the `User-Agent` and an option
   * the config's header; one key is never written twice (TS1117). That precedence is UNCONFIRMED.
   */
  private renderHeaderEntries(model: ISdkModel): string[] {
    const { client } = model;
    const entries = new Map<string, string>([
      [acceptHeaderName.toLowerCase(), `${acceptHeaderName}: 'application/json',`],
      userAgentEntry,
      ...(client.isStainlessHeadersOmitted ? [] : stainlessHeaderEntries),
      ...this.renderBrowserHeaderEntries(client),
    ]);
    for (const { name, value } of client.defaultHeaders) {
      entries.set(
        name.toLowerCase(),
        `${this.typeScriptNamingService.toPropertyKey(name)}: ${JSON.stringify(value)},`,
      );
    }
    for (const option of this.listTransportOptions(client, OptionTransportLocation.header)) {
      entries.set(
        (option.transport?.name ?? option.name).toLowerCase(),
        `${this.renderTransportKey(option)}: ${this.renderOptionRead(option, model.casing, clientSelfReference)}?.toString(),`,
      );
    }
    return [...entries.values()];
  }

  /**
   * Writes the headers sent only from a browser-like runtime, `targets.typescript.options.browser.
   * headers`, as one spread after the platform headers (TS-9, M2c task 117): `...(isRunningInBrowser()
   * ? { 'X-Acme-Browser': "1" } : {}),`. It is written whatever `omit_stainless_headers` says,
   * because these are the config's headers, not stainlex's. Like the platform spread it is keyed by a
   * name no header can have, so a default header or a header option of the same name, written after
   * it, wins (OD-24; UNCONFIRMED against Stainless).
   *
   * @returns the entry, or none when the config sets no browser header.
   */
  private renderBrowserHeaderEntries(client: IClientModel): Array<readonly [string, string]> {
    if (client.browser.headers.length === 0) {
      return [];
    }
    const headers = client.browser.headers.map(
      ({ name, value }) =>
        `${this.typeScriptNamingService.toPropertyKey(name)}: ${JSON.stringify(value)}`,
    );
    return [[browserHeadersKey, `...(isRunningInBrowser() ? { ${headers.join(', ')} } : {}),`]];
  }

  /**
   * Lists the options sent in one place, in option order. An option bound to a security scheme is
   * left out: its scheme alone sends it, so per-endpoint security can leave it out of a request, and
   * `SecuritySchemeShapeService` refuses a transport that does not repeat the scheme (task 26
   * concern 7, decision OD-32, UNCONFIRMED).
   */
  private listTransportOptions(
    client: IClientModel,
    location: OptionTransportLocation,
  ): IClientOptionModel[] {
    return client.options.filter(
      ({ transport, securitySchemeName }) =>
        transport?.location === location && securitySchemeName === null,
    );
  }

  /** Writes the key an option is sent under: its transport name, quoted when it must be. */
  private renderTransportKey(option: IClientOptionModel): string {
    return this.typeScriptNamingService.toPropertyKey(option.transport?.name ?? option.name);
  }

  /** Writes the read of an option's field through a reference to the client. */
  private renderOptionRead(
    option: IClientOptionModel,
    casing: ICasingModel,
    reference: string,
  ): string {
    return `${reference}.${this.typeScriptNamingService.toOptionName(option, casing)}`;
  }
}
