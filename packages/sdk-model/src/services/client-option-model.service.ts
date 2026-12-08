import type { IClientOptionConfig, IJsonObject, JsonValue, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { credentialRoleByConfigRole } from '../constants/credential-roles.constant.js';
import {
  isOptionTransportKey,
  optionTransportLocationByKey,
} from '../constants/option-transport-keys.constant.js';
import { OptionTransportLocation } from '../enums/option-transport-location.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { RequestEncoding } from '../enums/request-encoding.enum.js';
import type { ClientOptionValue, IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IHeaderEntryModel } from '../interfaces/i-header-entry-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IOptionTransportModel } from '../interfaces/i-option-transport-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/** The scalar each `client_settings.opts.*.type` value names. */
const primitiveKindByOptionType: Readonly<Record<IClientOptionConfig['type'], PrimitiveKind>> = {
  boolean: PrimitiveKind.boolean,
  number: PrimitiveKind.number,
  string: PrimitiveKind.string,
  integer: PrimitiveKind.integer,
};

/** The encodings of a body sent whole, which no body option can join (ruling N6). */
const wholeBodyEncodings: readonly RequestEncoding[] = [
  RequestEncoding.binary,
  RequestEncoding.ndjson,
  RequestEncoding.text,
];

/**
 * Whether a config value is a value of each option `type`: a `number` takes finite numbers only
 * (YAML `.nan` and `.inf` would be written as `null`), an `integer` whole numbers only.
 */
const valueGuardByOptionType: Readonly<
  Record<IClientOptionConfig['type'], (value: JsonValue) => value is ClientOptionValue>
> = {
  boolean: (value): value is boolean => typeof value === 'boolean',
  number: (value): value is number => typeof value === 'number' && Number.isFinite(value),
  string: (value): value is string => typeof value === 'string',
  integer: (value): value is number => Number.isInteger(value),
};

/**
 * Builds the client options of the SDK model from `client_settings.opts`, and the default headers
 * from `client_settings.default_headers` (F10, F11).
 *
 * @remarks
 * Split out of `ClientModelService` in M2a task 24, when the options gained their description,
 * example and default. An option reads its `type`, `description`, `example`, `default`, `read_env`
 * (as written: `default_env_prefix` never prefixes it), `nullable`, `server_variable` (task 25),
 * `send_in_header`, `send_as_query_param`, `send_as_body_param` and `send_as_path_param` (task 26),
 * `auth.security_scheme` and `auth.role`. Every other option key is reported by
 * `UnhonouredKeyReportService`.
 */
export class ClientOptionModelService {
  /**
   * @param keyPathService - writes the key path a refused value is reported at.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Builds every option, in the config's source order.
   *
   * @param context - the validated config, its key order and positions, and the collector, which
   *   receives a `Config/NotYetHonoured` Error for each `example` or `default` that is not a value of
   *   its option's `type`, and for each transport refused by `resolveTransport`.
   * @returns the options.
   */
  buildOptions(context: ISdkModelBuildContext): IClientOptionModel[] {
    const options = context.config.client_settings?.opts ?? {};
    const claimedTransports = new Map<string, string>();
    return context.keyOrder.listChildNames(['client_settings', 'opts']).flatMap((name) => {
      const option = options[name];
      return option === undefined
        ? []
        : [this.toClientOption(name, option, context, claimedTransports)];
    });
  }

  /**
   * Reports each option transport some methods never send, so none is dropped silently (P1):
   * `reportInertPathTransports` and `reportWholeBodyTransports`.
   *
   * @param options - the client options.
   * @param methods - every method of the SDK.
   * @param context - the config positions and the collector.
   */
  reportUnsentTransports(
    options: readonly IClientOptionModel[],
    methods: readonly IMethodModel[],
    context: ISdkModelBuildContext,
  ): void {
    this.reportInertPathTransports(options, methods, context);
    this.reportWholeBodyTransports(options, methods, context);
  }

  /**
   * Raises `Config/NotYetHonoured` (Warning) at each `send_as_path_param` that names no path
   * parameter of any method: the option would never be sent, so a misspelt name is surfaced (P1).
   * Unconfirmed name.
   *
   * @param options - the client options.
   * @param methods - every method of the SDK.
   * @param context - the config positions and the collector.
   */
  private reportInertPathTransports(
    options: readonly IClientOptionModel[],
    methods: readonly IMethodModel[],
    context: ISdkModelBuildContext,
  ): void {
    const pathNames = new Set(
      methods.flatMap(({ parameters }) =>
        parameters.flatMap(({ location, wireName }) =>
          location === ParameterLocation.path ? [wireName] : [],
        ),
      ),
    );
    for (const { name, transport } of options) {
      if (transport?.location !== OptionTransportLocation.path || pathNames.has(transport.name)) {
        continue;
      }
      const keyPath = this.keyPathService.format([
        'client_settings',
        'opts',
        name,
        'send_as_path_param',
      ]);
      context.collector.add({
        code: 'Config/NotYetHonoured',
        severity: DiagnosticSeverity.warning,
        message: `${keyPath} is not honoured yet, because no method has a path parameter named ${transport.name}.`,
        location: {
          spec: null,
          config: context.configDocument.positions.positionOf(keyPath),
          surface: null,
        },
        target: null,
        fix: `Name a path parameter of the spec in ${keyPath}, or remove it.`,
      });
    }
  }

  /**
   * Raises `Config/KeyNotApplicable` (Warning) at each `send_as_body_param` when some method sends
   * its body whole as binary, NDJSON or text: such a body is no object, so the option is never sent on it
   * (ruling N6), and P1 forbids dropping it silently. One finding per option names every such
   * endpoint. The key still applies to the methods with an object body, so it is a Warning, not the
   * code's usual Error. Unconfirmed against Stainless.
   *
   * @remarks
   * An option bound to a security scheme is skipped, because its scheme alone sends it (the writers
   * never join it to a body). A JSON body sent whole is outside this check, as ruling N6 leaves it.
   *
   * @param options - the client options.
   * @param methods - every method of the SDK.
   * @param context - the config positions and the collector.
   */
  private reportWholeBodyTransports(
    options: readonly IClientOptionModel[],
    methods: readonly IMethodModel[],
    context: ISdkModelBuildContext,
  ): void {
    const endpoints = methods
      .filter(
        ({ requestEncoding }) =>
          requestEncoding !== null && wholeBodyEncodings.includes(requestEncoding),
      )
      .map(({ httpMethod, path }) => `${httpMethod} ${path}`);
    if (endpoints.length === 0) {
      return;
    }
    for (const { name, transport, securitySchemeName } of options) {
      if (transport?.location !== OptionTransportLocation.body || securitySchemeName !== null) {
        continue;
      }
      const keyPath = this.keyPathService.format([
        'client_settings',
        'opts',
        name,
        'send_as_body_param',
      ]);
      context.collector.add({
        code: 'Config/KeyNotApplicable',
        severity: DiagnosticSeverity.warning,
        message: `${keyPath} does not apply to a binary, NDJSON or text body, so ${transport.name} is not sent on ${endpoints.join(', ')}.`,
        location: {
          spec: null,
          config: context.configDocument.positions.positionOf(keyPath),
          surface: null,
        },
        target: null,
        fix: 'Accept that these endpoints go without the option, or send it in a header or the query instead.',
      });
    }
  }

  /**
   * Builds a map of headers sent on every request, in the config's source order (F10): the client's
   * `client_settings.default_headers` (contract 7), or a resource's
   * `default_request_options.headers` (M2a task 27). Unconfirmed name.
   *
   * @remarks
   * The config schema accepts any value for a header. The reference names it a string map, so a
   * value that is not a string is refused with `Config/NotYetHonoured` at its key and not sent.
   * Whether Stainless converts or rejects such a value is UNCONFIRMED.
   *
   * @param keyTokens - the key tokens of the header map, such as
   *   `['client_settings', 'default_headers']`, which give the source order and locate a refusal.
   * @param headers - the header map as validated, or `undefined` when the config sets none.
   * @param context - the validated config, its key order and positions, and the collector.
   * @returns the headers, empty when the config sets none.
   */
  buildDefaultHeaders(
    keyTokens: readonly string[],
    headers: IJsonObject | undefined,
    context: ISdkModelBuildContext,
  ): IHeaderEntryModel[] {
    return context.keyOrder.listChildNames(keyTokens).flatMap((name) => {
      const value = headers?.[name];
      if (value === undefined) {
        return [];
      }
      if (typeof value === 'string') {
        return [{ name, value }];
      }
      const keyPath = this.keyPathService.format([...keyTokens, name]);
      this.reportNotYetHonoured(
        keyPath,
        `${keyPath}: ${JSON.stringify(value)} is not honoured yet, because a default header value must be a string.`,
        `Write ${keyPath} as a string, or remove it.`,
        context,
      );
      return [];
    });
  }

  /**
   * Maps one option entry.
   *
   * @remarks
   * An option is required unless it says `nullable: true`. Stainless's rule for an option without
   * `nullable` is UNCONFIRMED (F10 target contract 2); ruling M2-Q37 (D79) keeps `nullable: false`
   * and an absent `nullable` as required, which F10 acceptance 2 relies on. A required option with a
   * `default` always resolves, so it never fails construction. An option that names a scheme supplies its `auth.role`, the
   * whole `value` when it has none.
   */
  private toClientOption(
    name: string,
    option: IClientOptionConfig,
    context: ISdkModelBuildContext,
    claimedTransports: Map<string, string>,
  ): IClientOptionModel {
    const defaultValue = this.resolveOptionValue(name, option, 'default', context);
    return {
      name,
      type: primitiveKindByOptionType[option.type],
      environmentVariable: option.read_env ?? null,
      securitySchemeName: option.auth?.security_scheme ?? null,
      credentialRole:
        option.auth === undefined ? null : credentialRoleByConfigRole[option.auth.role ?? 'value'],
      isRequired: option.nullable !== true,
      isRequiredInTests: option.required_in_tests === true,
      isSetInTestClient: false,
      description: option.description ?? null,
      example: this.resolveOptionValue(name, option, 'example', context),
      defaultValue,
      serverVariable: option.server_variable ?? null,
      transport: this.resolveTransport(name, option, context, claimedTransports),
    };
  }

  /**
   * Resolves where an option's value is sent on every request: its first transport key in source
   * order (F10 contract 6). Each later one is refused with `Config/NotYetHonoured` at its key: one
   * value sent two ways is stainlex's own refusal, and whether Stainless allows it is UNCONFIRMED.
   * So is a transport whose name an earlier option already sends at the same location (a header
   * name compared case-insensitively): it would write one key twice, so it is refused at its key and
   * the option sends nothing.
   *
   * @param claimedTransports - the transports earlier options send, by location and name, holding
   *   the option's key path; this option's transport is added.
   */
  private resolveTransport(
    name: string,
    option: IClientOptionConfig,
    context: ISdkModelBuildContext,
    claimedTransports: Map<string, string>,
  ): IOptionTransportModel | null {
    const optionTokens = ['client_settings', 'opts', name];
    const [first, ...later] = context.keyOrder
      .listChildNames(optionTokens)
      .filter(isOptionTransportKey);
    if (first === undefined) {
      return null;
    }
    const optionPath = this.keyPathService.format(optionTokens);
    for (const key of later) {
      const keyPath = this.keyPathService.format([...optionTokens, key]);
      this.reportNotYetHonoured(
        keyPath,
        `${keyPath} is not honoured yet, because ${optionPath} already sends the option with ${first}.`,
        `Keep one of the send_* keys of ${optionPath}.`,
        context,
      );
    }
    const transportName = option[first];
    if (transportName === undefined) {
      return null;
    }
    const transport = { location: optionTransportLocationByKey[first], name: transportName };
    return this.claimTransport(transport, [...optionTokens, first], claimedTransports, context)
      ? transport
      : null;
  }

  /**
   * Claims a transport's location and name for one option, or refuses it with
   * `Config/NotYetHonoured` at its key when an earlier option already sends that name there (a
   * header name compared case-insensitively).
   *
   * @param transport - the option's transport.
   * @param keyTokens - the key path of its `send_*` key, as tokens.
   * @param claimedTransports - the claims so far, by location and name, holding each option's path.
   * @param context - the config positions and the collector.
   * @returns whether the option may send it.
   */
  private claimTransport(
    transport: IOptionTransportModel,
    keyTokens: readonly string[],
    claimedTransports: Map<string, string>,
    context: ISdkModelBuildContext,
  ): boolean {
    const { location, name } = transport;
    const claim = `${location} ${location === OptionTransportLocation.header ? name.toLowerCase() : name}`;
    const claimant = claimedTransports.get(claim);
    if (claimant === undefined) {
      claimedTransports.set(claim, this.keyPathService.format(keyTokens.slice(0, -1)));
      return true;
    }
    const keyPath = this.keyPathService.format(keyTokens);
    this.reportNotYetHonoured(
      keyPath,
      `${keyPath} is not honoured yet, because ${claimant} already sends ${name} there.`,
      `Send ${name} from one option only.`,
      context,
    );
    return false;
  }

  /**
   * Resolves an option's `default` or `example` when it is a value of the option's `type`, and
   * reports it when it is not.
   *
   * @remarks
   * The config schema accepts any value for both keys. A value of another type, such as `v3` for an
   * `integer` option or an object, would not compile in a typed SDK, so it is refused with
   * `Config/NotYetHonoured` at its key and read as unset. Whether Stainless converts or rejects such a
   * value is UNCONFIRMED.
   */
  private resolveOptionValue(
    name: string,
    option: IClientOptionConfig,
    key: 'default' | 'example',
    context: ISdkModelBuildContext,
  ): ClientOptionValue | null {
    const value = option[key];
    if (value === undefined) {
      return null;
    }
    if (valueGuardByOptionType[option.type](value)) {
      return value;
    }
    const keyPath = this.keyPathService.format(['client_settings', 'opts', name, key]);
    this.reportNotYetHonoured(
      keyPath,
      `${keyPath}: ${JSON.stringify(value)} is not honoured yet, because it is not a value of the option's type, ${option.type}.`,
      `Give ${keyPath} a ${option.type} value, or remove it.`,
      context,
    );
    return null;
  }

  /**
   * Raises one `Config/NotYetHonoured` Error at a key of `client_settings`.
   *
   * @param keyPath - the key the finding sits on.
   * @param message - the whole message, which starts with the key path.
   * @param fix - how to resolve it.
   * @param context - the config positions and the collector.
   */
  private reportNotYetHonoured(
    keyPath: string,
    message: string,
    fix: string,
    context: ISdkModelBuildContext,
  ): void {
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message,
      location: {
        spec: null,
        config: context.configDocument.positions.positionOf(keyPath),
        surface: null,
      },
      target: null,
      fix,
    });
  }
}
