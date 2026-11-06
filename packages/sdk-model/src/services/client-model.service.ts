import type { IClientOptionConfig, IStainlessConfig, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSecurityScheme, SpecPointerService } from '@stainlex/openapi';

import { credentialRoleByConfigRole } from '../constants/credential-roles.constant.js';
import { parameterLocationByIn } from '../constants/openapi.constant.js';
import { retryDefaults, timeoutDefaultMs } from '../constants/retry-defaults.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IEnvironmentModel } from '../interfaces/i-environment-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';
import type { ModelNamingService } from './model-naming.service.js';
import type { SecuritySchemeAuthService } from './security-scheme-auth.service.js';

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
  ['digest', SecuritySchemeKind.digest],
]);

/** Runs of characters that cannot appear in an environment variable name. */
const environmentVariableSeparatorPattern = /[^A-Za-z0-9]+/g;

/**
 * Builds the client model: the client class, its options and the security schemes they supply,
 * environments, retries and timeout (F10, F11, F12).
 *
 * @remarks
 * It reads only the keys it honours (`organization.name`, `environments`, and the `type`, `read_env`,
 * `nullable`, `auth.security_scheme` and `auth.role` of each option). Everything else is a default:
 * - the class name is `organization.name` in PascalCase, the default of
 *   `client_settings.default_client_name`;
 * - the prefix is `organization.name` in upper snake case, the default of
 *   `client_settings.default_env_prefix`;
 * - the retry policy and timeout are F12's defaults.
 *
 * Reading any other key here would contradict the `Config/NotYetHonoured` the report raises for it.
 *
 * Each scheme an option names is described from the spec's `components.securitySchemes`, because a
 * target writer never reads the spec, with its `x-stainless-auth` (the config's winning, F8). A scheme the spec does not define is a `Security/SchemeNotFound`
 * error at the option's `auth.security_scheme` (F11, ruling G44); it, one written as a `$ref`, and
 * one of a kind not modelled get no entry.
 */
export class ClientModelService {
  /**
   * @param modelNamingService - PascalCases the organisation name.
   * @param keyPathService - writes the key path a finding sits on.
   * @param securitySchemeAuthService - resolves each scheme's `x-stainless-auth`, the config
   *   winning.
   * @param specPointerService - writes each scheme's pointer, which locates findings about it.
   */
  constructor(
    private readonly modelNamingService: ModelNamingService,
    private readonly keyPathService: KeyPathService,
    private readonly securitySchemeAuthService: SecuritySchemeAuthService,
    private readonly specPointerService: SpecPointerService,
  ) {}

  /**
   * Builds the client model of one config.
   *
   * @param context - the validated config, its key order and positions, the spec whose security
   *   schemes the options name, and the collector.
   * @param methods - the methods of `resources.$client`, built with the resource tree (F6).
   * @param isPerEndpointSecurity - whether edition `2026-01-30`'s per-endpoint security is on.
   * @returns the client model. The retry policy is a fresh copy, so no two models share it.
   */
  buildClient(
    context: ISdkModelBuildContext,
    methods: readonly IMethodModel[],
    isPerEndpointSecurity: boolean,
  ): IClientModel {
    const { config, keyOrder } = context;
    const organizationName = config.organization.name;
    const options = this.buildOptions(config, keyOrder);
    const securitySchemes = this.buildSecuritySchemes(options, context);
    this.reportMissingSecuritySchemes(options, context);
    this.securitySchemeAuthService.reportInvalidRoles(options, securitySchemes, context);
    this.securitySchemeAuthService.reportDigestSchemes(securitySchemes, context);
    this.securitySchemeAuthService.reportUnappliedConfigAuth(
      options.flatMap(({ securitySchemeName }) => securitySchemeName ?? []),
      context,
    );
    return {
      className: this.modelNamingService.resolveTypeName(organizationName, context.casing),
      environmentVariablePrefix: organizationName
        .replace(environmentVariableSeparatorPattern, '_')
        .toUpperCase(),
      options,
      securitySchemes,
      isPerEndpointSecurity,
      environments: this.buildEnvironments(config, keyOrder),
      retryPolicy: { ...retryDefaults },
      timeoutMs: timeoutDefaultMs,
      methods,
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
   * An option is required unless it says `nullable: true`. Stainless's rule for an option without
   * `nullable` is UNCONFIRMED (F10 target contract 2), but F10 acceptance 2 has an `api_key` with
   * no `nullable` fail construction when it is missing. An option that names a scheme supplies its
   * `auth.role`, the whole `value` when it has none.
   */
  private toClientOption(name: string, option: IClientOptionConfig): IClientOptionModel {
    return {
      name,
      type: primitiveKindByOptionType[option.type],
      environmentVariable: option.read_env ?? null,
      securitySchemeName: option.auth?.security_scheme ?? null,
      credentialRole:
        option.auth === undefined ? null : credentialRoleByConfigRole[option.auth.role ?? 'value'],
      isRequired: option.nullable !== true,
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
   * Raises `Security/SchemeNotFound` for each option whose `auth.security_scheme` names a scheme the
   * spec does not define, at that key (F11; ruling G44).
   *
   * @param options - the client options, in source order.
   * @param context - the spec, the config positions and the collector.
   * @remarks
   * Without it, a misspelt scheme leaves the option sending no credential at all, silently (P1).
   */
  private reportMissingSecuritySchemes(
    options: readonly IClientOptionModel[],
    context: ISdkModelBuildContext,
  ): void {
    const schemes = context.spec.document.components?.securitySchemes ?? {};
    const definedNames = Object.keys(schemes);
    for (const option of options) {
      const name = option.securitySchemeName;
      if (name === null || schemes[name] !== undefined) {
        continue;
      }
      const keyPath = this.keyPathService.format([
        'client_settings',
        'opts',
        option.name,
        'auth',
        'security_scheme',
      ]);
      context.collector.add({
        code: 'Security/SchemeNotFound',
        severity: DiagnosticSeverity.error,
        message: `${keyPath} names the security scheme ${name}, which the spec's components.securitySchemes does not define.`,
        location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
        target: null,
        fix:
          definedNames.length === 0
            ? 'Define the scheme under components.securitySchemes in the spec.'
            : `Name one of the schemes the spec defines: ${definedNames.join(', ')}.`,
      });
    }
  }

  /**
   * Describes each scheme the options name, once, in the order the options first name it.
   */
  private buildSecuritySchemes(
    options: readonly IClientOptionModel[],
    context: ISdkModelBuildContext,
  ): ISecuritySchemeModel[] {
    const schemes = context.spec.document.components?.securitySchemes ?? {};
    const names = [...new Set(options.flatMap((option) => option.securitySchemeName ?? []))];
    return names.flatMap((name) => {
      const scheme = schemes[name];
      const kind = scheme === undefined ? [] : this.toSchemeKind(name, scheme);
      return kind.map((schemeKind) => ({
        ...schemeKind,
        specPointer: this.specPointerService.format(['components', 'securitySchemes', name]),
        ...this.securitySchemeAuthService.resolveAuth(name, scheme?.['x-stainless-auth'], context),
      }));
    });
  }

  /**
   * Describes how a scheme attaches its credential, or nothing for a kind not modelled.
   */
  private toSchemeKind(
    name: string,
    scheme: IOpenApiSecurityScheme,
  ): Array<Omit<ISecuritySchemeModel, 'authKeyword' | 'isBase64Disabled' | 'specPointer'>> {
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
