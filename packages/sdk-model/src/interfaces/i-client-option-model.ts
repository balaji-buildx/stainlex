import type { CredentialRole } from '../enums/credential-role.enum.js';
import type { PrimitiveKind } from '../enums/primitive-kind.enum.js';

/**
 * One client constructor argument, from `client_settings.opts` (F10).
 */
export interface IClientOptionModel {
  /** The snake_case option name from the config, for example `api_key`. A target writer cases it. */
  name: string;
  /** The value type. */
  type: PrimitiveKind;
  /** The environment variable the option falls back to, or `null` when it reads none. */
  environmentVariable: string | null;
  /** The security scheme the option supplies credentials for (F11), or `null`. */
  securitySchemeName: string | null;
  /**
   * Which part of the scheme's credentials the option supplies: `auth.role`, `value` when the
   * option names a scheme without one, or `null` when it names none (F11).
   */
  credentialRole: CredentialRole | null;
  /**
   * Whether construction fails when the option resolves to no value: `false` only for
   * `nullable: true` (F10 target contract 2).
   */
  isRequired: boolean;
}
