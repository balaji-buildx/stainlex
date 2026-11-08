import type { CredentialRole } from '../enums/credential-role.enum.js';
import type { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { IOptionTransportModel } from './i-option-transport-model.js';

/** A value a client option holds: its `default` or `example`, of the option's `type` (F10). */
export type ClientOptionValue = string | number | boolean;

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
   * Whether the option may not be left unset: `false` only for `nullable: true` (F10 target
   * contract 2; ruling M2-Q37, D79). Construction fails when a required option resolves to no value,
   * which one with a `default` never does.
   */
  isRequired: boolean;
  /**
   * Whether `required_in_tests: true`: the generated test client sets the option even when it is
   * nullable (F35, M2c task 122); `false` when unset.
   */
  isRequiredInTests: boolean;
  /**
   * Whether the generated test client sets the option: it is required, `required_in_tests: true`, or
   * it is one of the client's `testCredentialOptionNames`. The one place this is decided is
   * `ClientModelService.buildClient`, which stamps it; every target's tests read this field and no
   * other (F35, M2c tasks 122 and 125). `false` on an option `ClientOptionModelService` has built but
   * `buildClient` has not yet stamped.
   */
  isSetInTestClient: boolean;
  /** The option's `description`, its doc comment, or `null`. */
  description: string | null;
  /** The option's `example`, for generated tests and snippets (F34, F35), or `null`. */
  example: ClientOptionValue | null;
  /**
   * The `{var}` of the environment URLs the option fills, from `server_variable`, or `null`. Its
   * value is percent-encoded into the chosen environment's URL at construction (F10 contract 5).
   */
  serverVariable: string | null;
  /** The value the option resolves to after its argument and its environment variable, or `null`. */
  defaultValue: ClientOptionValue | null;
  /**
   * Where the option's resolved value is sent on every request, from its first `send_in_header`,
   * `send_as_query_param`, `send_as_body_param` or `send_as_path_param` in source order, or `null`
   * when it has none (F10 contract 6). An option that resolves to `null` sends nothing.
   */
  transport: IOptionTransportModel | null;
}
