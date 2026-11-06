import type { IClientOptionAuthConfig } from './i-client-option-auth-config.js';
import type { JsonValue } from './i-json-value.js';

/**
 * One `client_settings.opts.<name>` entry: a client constructor argument (F10).
 *
 * @remarks
 * Only the keys stainlex honours are typed. The transport keys stay in the runtime object and are
 * reported as not yet honoured.
 */
export interface IClientOptionConfig {
  /** The value type. Required by the Stainless config reference. */
  readonly type: 'boolean' | 'number' | 'string' | 'integer';
  /** The option's docstring. */
  readonly description?: string;
  /** A value for tests and snippets. The schema accepts any value; the SDK model checks its type. */
  readonly example?: JsonValue;
  /** The value used when the caller gives none. The schema accepts any value; the SDK model checks its type. */
  readonly default?: JsonValue;
  /** The environment variable the option falls back to, used as written (never prefixed). */
  readonly read_env?: string;
  /** Links the option to a security scheme it supplies credentials for (F11). */
  readonly auth?: IClientOptionAuthConfig;
  /** The `{var}` of the environment URLs this option fills, percent-encoded (F10 target contract 5). */
  readonly server_variable?: string;
  /** Whether the caller may leave the option out: `true` makes it optional (F10 target contract 2). */
  readonly nullable?: boolean;
}
