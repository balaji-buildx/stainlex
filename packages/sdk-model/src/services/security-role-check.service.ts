import type { KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import {
  configRoleByCredentialRole,
  credentialRolesBySchemeKind,
  exactlyOnceSchemeKinds,
} from '../constants/credential-roles.constant.js';
import { CredentialRole } from '../enums/credential-role.enum.js';
import { SecuritySchemeKind } from '../enums/security-scheme-kind.enum.js';
import type { IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { IModelDeclarationContext } from '../interfaces/i-model-declaration-context.js';
import type { ISecuritySchemeModel } from '../interfaces/i-security-scheme-model.js';

/**
 * Checks that the options supplying a security scheme's credentials fill its roles (F11): each
 * option's `auth.role` is one its scheme's kind takes, and a basic or OAuth2 scheme has each of its
 * roles supplied by exactly one option. An OAuth2 scheme with no client-credentials flow takes one
 * `value` option, sent as a bearer token (F11: the user brings their own token).
 */
export class SecurityRoleCheckService {
  /**
   * @param keyPathService - writes the config key paths a finding names.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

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
      const isTokenSupplied = scheme.kind === SecuritySchemeKind.oauth2 && scheme.tokenUrl === null;
      const roles = isTokenSupplied
        ? [CredentialRole.value]
        : credentialRolesBySchemeKind[scheme.kind];
      if (roles === undefined) {
        continue;
      }
      const suppliers = options.filter(
        ({ securitySchemeName }) => securitySchemeName === scheme.name,
      );
      const hasRoleNotTaken = this.reportRolesNotTaken(scheme, roles, suppliers, context);
      if (!hasRoleNotTaken && !isTokenSupplied && exactlyOnceSchemeKinds.includes(scheme.kind)) {
        this.reportRolesNotOnceSupplied(scheme, roles, suppliers, context);
      }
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
      location: {
        spec: null,
        config: context.configDocument.positions.positionOf(keyPath),
        surface: null,
      },
      target: null,
      fix: 'Give each option of the scheme one of its roles with auth.role, each role once.',
    });
  }
}
