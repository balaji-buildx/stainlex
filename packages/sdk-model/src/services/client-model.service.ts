import {
  EditionSwitch,
  type EditionService,
  type IClientOptionConfig,
  type IConfigDocument,
  type IResolvedEditions,
  type IStainlessConfig,
} from '@stainlex/config';
import { type DiagnosticCollector, DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSecurityScheme, ISpecDocument } from '@stainlex/openapi';

import { parameterLocationByIn } from '../constants/openapi.constant.js';
import { retryDefaults, timeoutDefaultMs } from '../constants/retry-defaults.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IEnvironmentModel } from '../interfaces/i-environment-model.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';
import type { ModelNamingService } from './model-naming.service.js';

/** The scalar each `client_settings.opts.*.type` value names. */
const primitiveKindByOptionType: Readonly<Record<IClientOptionConfig['type'], PrimitiveKind>> = {
  boolean: PrimitiveKind.boolean,
  number: PrimitiveKind.number,
  string: PrimitiveKind.string,
  integer: PrimitiveKind.integer,
};

/** The kind of each `type: http` scheme the SDK model describes, by its lowercase `scheme`. */
const securitySchemeKindByHttpScheme: ReadonlyMap<string, SecuritySchemeKind> = new Map([
  ['bearer', SecuritySchemeKind.bearer],
  ['basic', SecuritySchemeKind.basic],
]);

/** The opt-out key of per-endpoint security, and where its finding goes when it is set `true`. */
const perEndpointSecurityKeyPath = 'settings.per_endpoint_security';

/** Runs of characters that cannot appear in an environment variable name. */
const environmentVariableSeparatorPattern = /[^A-Za-z0-9]+/g;

/**
 * Builds the client model: the client class, its options and the security schemes they supply,
 * environments, retries and timeout (F10, F11, F12).
 *
 * @remarks
 * M0 reads only the keys it honours (`organization.name`, `environments`, and the `type`, `read_env`
 * and `auth.security_scheme` of each option). Everything else is a default:
 * - the class name is `organization.name` in PascalCase, the default of
 *   `client_settings.default_client_name`;
 * - the prefix is `organization.name` in upper snake case, the default of
 *   `client_settings.default_env_prefix`;
 * - the retry policy and timeout are F12's defaults.
 *
 * Reading any other key here would contradict the `Config/NotYetHonoured` the report raises for it.
 *
 * Each scheme an option names is described from the spec's `components.securitySchemes`, because a
 * target writer never reads the spec. A scheme the spec does not define (`Security/SchemeNotFound`
 * is not catalogued yet), one written as a `$ref`, and one of a kind not modelled get no entry.
 */
export class ClientModelService {
  /**
   * @param modelNamingService - PascalCases the organisation name.
   * @param editionService - says whether the edition switches per-endpoint security on.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly editionService: EditionService,
  ) {}

  /**
   * Reports per-endpoint security when the edition switches it on, because M0 does not model it.
   *
   * @param config - the validated config.
   * @param configDocument - the loaded config, for the finding's position.
   * @param editions - the resolved editions.
   * @param collector - receives one `Config/NotYetHonoured` error when the switch is on.
   * @remarks
   * Edition `2026-01-30` makes each operation send only the credentials its own `security` lists
   * (F11 target contract 5). The SDK model has no per-operation security yet, so an SDK built from
   * it would send every credential on every request: silently wrong output, which P1 forbids. The
   * finding sits on `settings.per_endpoint_security` when that key is written `true`, and on the
   * `edition` key otherwise, because that is what switched the behaviour on.
   */
  reportPerEndpointSecurity(
    config: IStainlessConfig,
    configDocument: IConfigDocument,
    editions: IResolvedEditions,
    collector: DiagnosticCollector,
  ): void {
    const editionSwitch = EditionSwitch.perEndpointSecurity;
    if (!this.editionService.isSwitchOn(editionSwitch, editions, config, null)) {
      return;
    }
    const isSetExplicitly = config.settings?.per_endpoint_security === true;
    const keyPath = isSetExplicitly ? perEndpointSecurityKeyPath : 'edition';
    collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `Per-endpoint security, which edition ${editions.topLevel} switches on, is not honoured yet (F11, phase 1).`,
      location: { spec: null, config: configDocument.positions.positionOf(keyPath) },
      target: null,
      fix: `Set ${perEndpointSecurityKeyPath}: false to keep sending every credential on every request.`,
    });
  }

  /**
   * Builds the client model of one config.
   *
   * @param config - the validated config.
   * @param keyOrder - the config's key order, which options and environments follow.
   * @param spec - the spec whose security schemes the options name.
   * @returns the client model. The retry policy is a fresh copy, so no two models share it.
   */
  buildClient(
    config: IStainlessConfig,
    keyOrder: IConfigKeyOrder,
    spec: ISpecDocument,
  ): IClientModel {
    const organizationName = config.organization.name;
    const options = this.buildOptions(config, keyOrder);
    return {
      className: this.modelNamingService.resolveTypeName(organizationName),
      environmentVariablePrefix: organizationName
        .replace(environmentVariableSeparatorPattern, '_')
        .toUpperCase(),
      options,
      securitySchemes: this.buildSecuritySchemes(options, spec),
      environments: this.buildEnvironments(config, keyOrder),
      retryPolicy: { ...retryDefaults },
      timeoutMs: timeoutDefaultMs,
    };
  }

  private buildOptions(config: IStainlessConfig, keyOrder: IConfigKeyOrder): IClientOptionModel[] {
    const options = config.client_settings?.opts ?? {};
    return keyOrder.listChildNames(['client_settings', 'opts']).flatMap((name) => {
      const option = options[name];
      return option === undefined ? [] : [this.toClientOption(name, option)];
    });
  }

  /**
   * Maps one option entry.
   *
   * @remarks
   * An option is required unless the config says otherwise. `nullable` is not honoured in M0, and
   * Stainless's rule for an option without it is UNCONFIRMED (F10 target contract 2), but F10
   * acceptance 2 has an `api_key` with no `nullable` fail construction when it is missing.
   */
  private toClientOption(name: string, option: IClientOptionConfig): IClientOptionModel {
    return {
      name,
      type: primitiveKindByOptionType[option.type],
      environmentVariable: option.read_env ?? null,
      securitySchemeName: option.auth?.security_scheme ?? null,
      isRequired: true,
    };
  }

  private buildEnvironments(
    config: IStainlessConfig,
    keyOrder: IConfigKeyOrder,
  ): IEnvironmentModel[] {
    const environments = config.environments ?? {};
    return keyOrder.listChildNames(['environments']).flatMap((name) => {
      const baseUrl = environments[name];
      return baseUrl === undefined ? [] : [{ name, baseUrl }];
    });
  }

  /**
   * Describes each scheme the options name, once, in the order the options first name it.
   */
  private buildSecuritySchemes(
    options: readonly IClientOptionModel[],
    spec: ISpecDocument,
  ): ISecuritySchemeModel[] {
    const schemes = spec.document.components?.securitySchemes ?? {};
    const names = [...new Set(options.flatMap((option) => option.securitySchemeName ?? []))];
    return names.flatMap((name) => {
      const scheme = schemes[name];
      return scheme === undefined ? [] : this.toSecurityScheme(name, scheme);
    });
  }

  private toSecurityScheme(name: string, scheme: IOpenApiSecurityScheme): ISecuritySchemeModel[] {
    const apiKeyLocation = parameterLocationByIn.get(scheme.in ?? '');
    if (scheme.type === 'apiKey' && scheme.name !== undefined && apiKeyLocation !== undefined) {
      return [{ name, kind: SecuritySchemeKind.apiKey, apiKeyName: scheme.name, apiKeyLocation }];
    }
    const kind = this.resolveSchemeKind(scheme);
    return kind === undefined ? [] : [{ name, kind, apiKeyName: null, apiKeyLocation: null }];
  }

  /**
   * Says how a non-`apiKey` scheme attaches its credential, or `undefined` for a kind not modelled.
   */
  private resolveSchemeKind(scheme: IOpenApiSecurityScheme): SecuritySchemeKind | undefined {
    if (scheme.type === 'oauth2') {
      return SecuritySchemeKind.oauth2;
    }
    if (scheme.type !== 'http') {
      return undefined;
    }
    return securitySchemeKindByHttpScheme.get((scheme.scheme ?? '').toLowerCase());
  }
}
