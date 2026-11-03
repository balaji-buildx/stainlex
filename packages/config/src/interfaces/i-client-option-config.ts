import type { IClientOptionAuthConfig } from './i-client-option-auth-config.js';

/**
 * One `client_settings.opts.<name>` entry: a client constructor argument (F10).
 *
 * @remarks
 * Only the keys stainlex honours are typed. `default`, `description` and the transport keys stay in
 * the runtime object and are reported as not yet honoured.
 */
export interface IClientOptionConfig {
  /** The value type. Required by the Stainless config reference. */
  readonly type: 'boolean' | 'number' | 'string' | 'integer';
  /** The environment variable the option falls back to, used as written (never prefixed). */
  readonly read_env?: string;
  /** Links the option to a security scheme it supplies credentials for (F11). */
  readonly auth?: IClientOptionAuthConfig;
  /** Whether the caller may leave the option out: `true` makes it optional (F10 target contract 2). */
  readonly nullable?: boolean;
}
