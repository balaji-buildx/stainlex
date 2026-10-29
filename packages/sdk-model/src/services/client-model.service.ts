import type { IClientOptionConfig, IStainlessConfig } from '@stainlex/config';
import type { IOpenApiSecurityScheme, ISpecDocument } from '@stainlex/openapi';

import { retryDefaults, timeoutDefaultMs } from '../constants/retry-defaults.constant.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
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

/** Where an `apiKey` scheme's `in` sends the key. */
const apiKeyLocationByIn: ReadonlyMap<string, ParameterLocation> = new Map([
  ['header', ParameterLocation.header],
  ['query', ParameterLocation.query],
  ['cookie', ParameterLocation.cookie],
]);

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
   */
  constructor(private readonly modelNamingService: ModelNamingService) {}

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
    const apiKeyLocation = apiKeyLocationByIn.get(scheme.in ?? '');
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
