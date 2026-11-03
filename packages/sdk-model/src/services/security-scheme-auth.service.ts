import {
  type ISecuritySchemeAuthConfig,
  isJsonObject,
  type JsonValue,
  type KeyPathService,
} from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';
import type { SpecPointerService } from '@stainlex/openapi';

import {
  configRoleByCredentialRole,
  credentialRolesBySchemeKind,
  exactlyOnceSchemeKinds,
} from '../constants/credential-roles.constant.js';
import type { CredentialRole } from '../enums/credential-role.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';
import type { SchemaDiagnosticService } from './schema-diagnostic.service.js';

/** The `x-stainless-auth` keys and the JSON kind each value must be (F11). */
const authKeyKinds: ReadonlyArray<[keyof ISecuritySchemeAuthConfig, string]> = [
  ['scheme_keyword', 'string'],
  ['disable_base64', 'boolean'],
];

/**
 * Resolves each security scheme's `x-stainless-auth`, which the config and the spec can both set,
 * the config winning (F8, F11), and checks that the options supplying a scheme's credentials fill
 * its roles (F11).
 *
 * @remarks
 * A `security_schemes.<name>.x-stainless-auth` in the config wins over the spec scheme's, which
 * then raises `OAS/ExtensionOverriddenByConfig` (Note). The whole block wins, not key by key
 * (UNCONFIRMED, D38).
 */
export class SecuritySchemeAuthService {
  /**
   * @param specPointerService - writes and locates the extensions' pointers.
   * @param keyPathService - writes the config key paths a finding names.
   * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
   */
  constructor(
    private readonly specPointerService: SpecPointerService,
    private readonly keyPathService: KeyPathService,
    private readonly schemaDiagnosticService: SchemaDiagnosticService,
  ) {}

  /**
   * Resolves a security scheme's `x-stainless-auth`: the config's when it sets one, else the
   * spec's.
   *
   * @param name - the scheme's name in `components.securitySchemes`.
   * @param specAuth - the spec scheme's `x-stainless-auth`, untrusted, if it has one.
   * @param context - the config, the spec and the collector.
   * @returns the auth keyword and whether base64 is disabled.
   */
  resolveAuth(
    name: string,
    specAuth: JsonValue | undefined,
    context: IModelDeclarationContext,
  ): Pick<ISecuritySchemeModel, 'authKeyword' | 'isBase64Disabled'> {
    const schemes = context.config.security_schemes ?? {};
    const configAuth = Object.hasOwn(schemes, name)
      ? schemes[name]?.['x-stainless-auth']
      : undefined;
    const jsonPointer = this.specPointerService.format([
      'components',
      'securitySchemes',
      name,
      'x-stainless-auth',
    ]);
    if (configAuth !== undefined && specAuth !== undefined) {
      this.reportOverridden(name, jsonPointer, context);
    }
    const auth = configAuth ?? this.readSpecAuth(specAuth, jsonPointer, context);
    return {
      authKeyword: auth.scheme_keyword ?? null,
      isBase64Disabled: auth.disable_base64 === true,
    };
  }

  /**
   * Reports each config `security_schemes.<name>.x-stainless-auth` that applies to no scheme the
   * client describes, which would otherwise change nothing silently (P1):
   * `Security/SchemeNotFound` (Error) for a scheme the spec does not define, and
   * `Config/NotYetHonoured` (Note: no generated output depends on it) for one no client option
   * supplies.
   *
   * @param describedNames - the schemes the client describes: those its options supply.
   * @param context - the config, its key order and positions, the spec and the collector.
   */
  reportUnappliedConfigAuth(
    describedNames: readonly string[],
    context: IModelDeclarationContext,
  ): void {
    const specSchemes = context.spec.document.components?.securitySchemes ?? {};
    const configSchemes = context.config.security_schemes ?? {};
    for (const name of context.keyOrder.listChildNames(['security_schemes'])) {
      const hasAuth = configSchemes[name]?.['x-stainless-auth'] !== undefined;
      if (!hasAuth || describedNames.includes(name)) {
        continue;
      }
      this.reportUnappliedAuth(name, Object.hasOwn(specSchemes, name), context);
    }
  }

  /**
   * Reports `Security/InvalidSchemeRole` (Error) for each option whose `auth.role` its scheme does
   * not take and, for basic and OAuth2 schemes, for each role that not exactly one option supplies
   * (F11, P1). A digest scheme takes no role: no target writes it.
   *
   * @param options - the client options, in source order.
   * @param schemes - the schemes the options supply, each once.
   * @param context - the config, its positions and the collector.
   */
  reportInvalidRoles(
    options: readonly IClientOptionModel[],
    schemes: readonly ISecuritySchemeModel[],
    context: IModelDeclarationContext,
  ): void {
    for (const scheme of schemes) {
      const roles = credentialRolesBySchemeKind[scheme.kind];
      if (roles === undefined) {
        continue;
      }
      const suppliers = options.filter(
        ({ securitySchemeName }) => securitySchemeName === scheme.name,
      );
      const hasRoleNotTaken = this.reportRolesNotTaken(scheme, roles, suppliers, context);
      if (!hasRoleNotTaken && exactlyOnceSchemeKinds.includes(scheme.kind)) {
        this.reportRolesNotOnceSupplied(scheme, roles, suppliers, context);
      }
    }
  }

  /**
   * Reports `Security/DigestAuthNotSupported` (Warning) for each digest scheme: no target writes
   * it, so no credential is sent for it (F11 "Per-language surface"; stainlex v1 says so on every
   * target).
   *
   * @param schemes - the schemes the options supply, each once.
   * @param context - the spec's positions and the collector.
   */
  reportDigestSchemes(
    schemes: readonly ISecuritySchemeModel[],
    context: IModelDeclarationContext,
  ): void {
    for (const scheme of schemes.filter(({ kind }) => kind === SecuritySchemeKind.digest)) {
      context.collector.add({
        code: 'Security/DigestAuthNotSupported',
        severity: DiagnosticSeverity.warning,
        message: `${scheme.name} uses digest authentication, which is skipped: no credential is sent for it.`,
        location: {
          spec: this.specPointerService.locateNode(context.spec.positions, scheme.specPointer).spec,
          config: null,
        },
        target: null,
        fix: null,
      });
    }
  }

  /**
   * Reports each option of a scheme whose role the scheme's kind does not take.
   *
   * @returns whether any option was reported.
   */
  private reportRolesNotTaken(
    scheme: ISecuritySchemeModel,
    roles: readonly CredentialRole[],
    suppliers: readonly IClientOptionModel[],
    context: IModelDeclarationContext,
  ): boolean {
    const roleNames = roles.map((role) => configRoleByCredentialRole[role]).join(' and ');
    let hasRoleNotTaken = false;
    for (const option of suppliers) {
      const { credentialRole } = option;
      if (credentialRole !== null && !roles.includes(credentialRole)) {
        hasRoleNotTaken = true;
        this.reportRole(
          option,
          `${scheme.name} is a ${scheme.kind} scheme, which takes the roles ${roleNames}; ${option.name} supplies ${configRoleByCredentialRole[credentialRole]}.`,
          context,
        );
      }
    }
    return hasRoleNotTaken;
  }

  /**
   * Reports each role a scheme needs that not exactly one option supplies, at the second option
   * that supplies it, or at the scheme's first option when none does.
   */
  private reportRolesNotOnceSupplied(
    scheme: ISecuritySchemeModel,
    roles: readonly CredentialRole[],
    suppliers: readonly IClientOptionModel[],
    context: IModelDeclarationContext,
  ): void {
    for (const role of roles) {
      const supplying = suppliers.filter(({ credentialRole }) => credentialRole === role);
      const target = supplying[1] ?? suppliers[0];
      if (supplying.length !== 1 && target !== undefined) {
        this.reportRole(
          target,
          `${scheme.name} needs exactly one option with the role ${configRoleByCredentialRole[role]}; ${supplying.length} supply it.`,
          context,
        );
      }
    }
  }

  /** Raises one `Security/InvalidSchemeRole` at the option's `auth.role`, else its `auth.security_scheme`. */
  private reportRole(
    option: IClientOptionModel,
    message: string,
    context: IModelDeclarationContext,
  ): void {
    const hasRole = context.config.client_settings?.opts?.[option.name]?.auth?.role !== undefined;
    const keyPath = this.keyPathService.format([
      'client_settings',
      'opts',
      option.name,
      'auth',
      hasRole ? 'role' : 'security_scheme',
    ]);
    context.collector.add({
      code: 'Security/InvalidSchemeRole',
      severity: DiagnosticSeverity.error,
      message: `${keyPath}: ${message}`,
      location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
      target: null,
      fix: 'Give each option of the scheme one of its roles with auth.role, each role once.',
    });
  }

  /** Reports one config `x-stainless-auth` that applies to no scheme the client describes. */
  private reportUnappliedAuth(
    name: string,
    isInSpec: boolean,
    context: IModelDeclarationContext,
  ): void {
    const keyPath = this.keyPathService.format(['security_schemes', name, 'x-stainless-auth']);
    context.collector.add({
      code: isInSpec ? 'Config/NotYetHonoured' : 'Security/SchemeNotFound',
      severity: isInSpec ? DiagnosticSeverity.note : DiagnosticSeverity.error,
      message: isInSpec
        ? `${keyPath} is not honoured: no client option supplies ${name}, so no generated output depends on it.`
        : `${keyPath} names the security scheme ${name}, which the spec's components.securitySchemes does not define.`,
      location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
      target: null,
      fix: null,
    });
  }

  /** Reports a spec `x-stainless-auth` the config's replaces. */
  private reportOverridden(
    name: string,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): void {
    const keyPath = this.keyPathService.format(['security_schemes', name, 'x-stainless-auth']);
    context.collector.add({
      code: 'OAS/ExtensionOverriddenByConfig',
      severity: DiagnosticSeverity.note,
      message: `The spec's x-stainless-auth on ${name} is ignored: ${keyPath} in the config wins.`,
      location: {
        spec: this.specPointerService.locateNode(context.spec.positions, jsonPointer).spec,
        config: context.configDocument.positions.positionOf(keyPath),
      },
      target: null,
      fix: null,
    });
  }

  /**
   * Reads a spec scheme's `x-stainless-auth`, reporting a key of the wrong kind, which is ignored.
   * A value that is not a mapping is reported by the extension scan.
   */
  private readSpecAuth(
    specAuth: JsonValue | undefined,
    jsonPointer: string,
    context: IModelDeclarationContext,
  ): ISecuritySchemeAuthConfig {
    if (specAuth === undefined || !isJsonObject(specAuth)) {
      return {};
    }
    for (const [key, kind] of authKeyKinds) {
      const value = specAuth[key];
      if (value !== undefined && typeof value !== kind) {
        this.schemaDiagnosticService.report(context, {
          code: 'OAS/ExtensionShapeInvalid',
          severity: DiagnosticSeverity.warning,
          message: `x-stainless-auth.${key} must be a ${kind}, so it is ignored.`,
          jsonPointer: `${jsonPointer}/${key}`,
          fix: null,
        });
      }
    }
    const { scheme_keyword: schemeKeyword, disable_base64: disableBase64 } = specAuth;
    return {
      scheme_keyword: typeof schemeKeyword === 'string' ? schemeKeyword : undefined,
      disable_base64: typeof disableBase64 === 'boolean' ? disableBase64 : undefined,
    };
  }
}
