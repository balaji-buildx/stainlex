import type { credentialRoleNames } from '../constants/credential-role-names.constant.js';

/**
 * The `client_settings.opts.<name>.auth` block: which security scheme an option supplies (F11).
 *
 * @remarks
 * `role` is honoured (F11): which part of the credentials the option supplies, `value` when omitted.
 */
export interface IClientOptionAuthConfig {
  /** The name of a scheme in the spec's `components.securitySchemes`. Required in this form. */
  readonly security_scheme: string;
  /** Which part of the credentials the option supplies; `value` when omitted. */
  readonly role?: (typeof credentialRoleNames)[number];
}
