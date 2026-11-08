import type { IClientOptionAuthConfig } from './i-client-option-auth-config.js';
import type { JsonValue } from './i-json-value.js';

/**
 * One `client_settings.opts.<name>` entry: a client constructor argument (F10).
 *
 * @remarks
 * Only the keys stainlex honours are typed.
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
  /** Whether generated tests set the option even when it is nullable (F35, M2c task 122). */
  readonly required_in_tests?: boolean;
  /** The header that carries the option's value on every request (F10 target contract 6). */
  readonly send_in_header?: string;
  /** The query parameter the option's value fills on every request (F10 target contract 6). */
  readonly send_as_query_param?: string;
  /** The body property the option's value fills on every JSON-object body (F10 target contract 6). */
  readonly send_as_body_param?: string;
  /** The path parameter the option's value fills when the call gives none (F10 target contract 6). */
  readonly send_as_path_param?: string;
}
