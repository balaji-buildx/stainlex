import type { IClientOptionConfig, IStainlessConfig } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { IOpenApiSecurityScheme } from '@stainlex/openapi';

import { credentialRoleByConfigRole } from '../constants/credential-roles.constant.js';
import { parameterLocationByIn } from '../constants/openapi.constant.js';
import { retryDefaults, timeoutDefaultMs } from '../constants/retry-defaults.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientModel } from '../interfaces/i-client-model.js';
import type { IClientModelParts } from '../interfaces/i-client-model-parts.js';
import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import type { IEnvironmentModel } from '../interfaces/i-environment-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';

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
   * @param parts - the naming, key-path, pointer and security services the client model is built with.
   */
  constructor(private readonly parts: IClientModelParts) {}

  /**
   * Builds the client model of one config.
   *
   * @param context - the validated config, its key order and positions, the spec whose security
   *   schemes the options name, and the collector.
   * @param methods - the methods of `resources.$client`, built with the resource tree (F6).
   * @param writtenMethods - every method of the SDK, in source order: the client's, then each
   *   resource's with its sub-resources', whose security alternatives the options are read against.
   * @param isPerEndpointSecurity - whether edition `2026-01-30`'s per-endpoint security is on.
   * @returns the client model. The retry policy is a fresh copy, so no two models share it.
   */
  buildClient(
    context: ISdkModelBuildContext,
    methods: readonly IMethodModel[],
    writtenMethods: readonly IMethodModel[],
    isPerEndpointSecurity: boolean,
  ): IClientModel {
    const { config, keyOrder } = context;
    const organizationName = config.organization.name;
    const options = this.buildOptions(config, keyOrder);
    const specSchemes = this.parts.securitySchemeSourceService.resolveSchemes(context);
    const securitySchemes = this.buildSecuritySchemes(options, specSchemes, context);
    this.reportMissingSecuritySchemes(options, specSchemes, context);
    this.parts.securitySchemeSourceService.reportMissingRootSecurity(context);
    this.parts.securityRoleCheckService.reportInvalidRoles(options, securitySchemes, context);
    this.parts.securitySchemeAuthService.reportDigestSchemes(securitySchemes, context);
    this.parts.securitySchemeAuthService.reportUnappliedConfigAuth(
      options.flatMap(({ securitySchemeName }) => securitySchemeName ?? []),
      context,
    );
    const alternatives = [
      ...(this.parts.securitySchemeSourceService.resolveRootSecurity(context) ?? []),
      ...writtenMethods.flatMap((method) => method.securityAlternatives),
    ];
    this.parts.securityRequirementService.reportUnnecessarilyRequired(
      options,
      alternatives,
      context,
    );
    return {
      className: this.parts.modelNamingService.resolveTypeName(organizationName, context.casing),
      environmentVariablePrefix: organizationName
        .replace(environmentVariableSeparatorPattern, '_')
        .toUpperCase(),
      options,
      securitySchemes,
      testCredentialOptionNames: this.parts.securityRequirementService.selectTestCredentialOptions(
        options,
        alternatives,
      ),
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
   * Raises `Security/SchemeNotFound` for each option whose `auth.security_scheme` names a scheme no
   * valid scheme of the spec or the config carries, at that key, saying whether it is undefined or
   * was skipped as not valid (F11; ruling G44).
   *
   * @param options - the client options, in source order.
   * @param schemes - the valid schemes the spec and the config define.
   * @param context - the spec, the config positions and the collector.
   * @remarks
   * Without it, a misspelt scheme leaves the option sending no credential at all, silently (P1).
   */
  private reportMissingSecuritySchemes(
    options: readonly IClientOptionModel[],
    schemes: ReadonlyMap<string, IOpenApiSecurityScheme>,
    context: ISdkModelBuildContext,
  ): void {
    for (const option of options) {
      const name = option.securitySchemeName;
      if (name === null || schemes.has(name)) {
        continue;
      }
      const keyPath = this.parts.keyPathService.format([
        'client_settings',
        'opts',
        option.name,
        'auth',
        'security_scheme',
      ]);
      const { reason, fix } = this.parts.securitySchemeSourceService.describeMissingScheme(
        name,
        context,
      );
      context.collector.add({
        code: 'Security/SchemeNotFound',
        severity: DiagnosticSeverity.error,
        message: `${keyPath} names the security scheme ${name}, ${reason}.`,
        location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
        target: null,
        fix,
      });
    }
  }

  /**
   * Describes each scheme the options name, once, in the order the options first name it.
   */
  private buildSecuritySchemes(
    options: readonly IClientOptionModel[],
    schemes: ReadonlyMap<string, IOpenApiSecurityScheme>,
    context: ISdkModelBuildContext,
  ): ISecuritySchemeModel[] {
    const names = [...new Set(options.flatMap((option) => option.securitySchemeName ?? []))];
    return names.flatMap((name) => {
      const scheme = schemes.get(name);
      const kind = scheme === undefined ? [] : this.toSchemeKind(name, scheme);
      return kind.map((schemeKind) => ({
        ...schemeKind,
        specPointer: this.parts.specPointerService.format(['components', 'securitySchemes', name]),
        ...this.parts.securitySchemeAuthService.resolveAuth(
          name,
          scheme?.['x-stainless-auth'],
          context,
        ),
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
      return [
        {
          name,
          kind: SecuritySchemeKind.apiKey,
          apiKeyName: scheme.name,
          apiKeyLocation,
          tokenUrl: null,
        },
      ];
    }
    const kind = this.resolveSchemeKind(scheme);
    return kind === undefined
      ? []
      : [
          {
            name,
            kind,
            apiKeyName: null,
            apiKeyLocation: null,
            tokenUrl: this.resolveTokenUrl(scheme),
          },
        ];
  }

  /**
   * Reads an OAuth2 scheme's `clientCredentials` token URL as written, or `null` when the scheme
   * has no such flow: the user then brings their own token (F11).
   */
  private resolveTokenUrl(scheme: IOpenApiSecurityScheme): string | null {
    return scheme.type === 'oauth2' ? (scheme.flows?.clientCredentials?.tokenUrl ?? null) : null;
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
