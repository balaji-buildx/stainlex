import type { IClientOptionConfig, JsonValue, KeyPathService } from '@stainlex/config';
import { DiagnosticSeverity } from '@stainlex/diagnostics';

import { credentialRoleByConfigRole } from '../constants/credential-roles.constant.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import type { ClientOptionValue, IClientOptionModel } from '../interfaces/i-client-option-model.js';
import type { ISdkModelBuildContext } from '../interfaces/i-sdk-model-build-context.js';

/** The scalar each `client_settings.opts.*.type` value names. */
const primitiveKindByOptionType: Readonly<Record<IClientOptionConfig['type'], PrimitiveKind>> = {
  boolean: PrimitiveKind.boolean,
  number: PrimitiveKind.number,
  string: PrimitiveKind.string,
  integer: PrimitiveKind.integer,
};

/**
 * Whether a config value is a value of each option `type`: a `number` takes finite numbers only
 * (YAML `.nan` and `.inf` would be written as `null`), an `integer` whole numbers only.
 */
const valueGuardByOptionType: Readonly<
  Record<IClientOptionConfig['type'], (value: JsonValue) => value is ClientOptionValue>
> = {
  boolean: (value): value is boolean => typeof value === 'boolean',
  number: (value): value is number => typeof value === 'number' && Number.isFinite(value),
  string: (value): value is string => typeof value === 'string',
  integer: (value): value is number => Number.isInteger(value),
};

/**
 * Builds the client options of the SDK model from `client_settings.opts` (F10, F11).
 *
 * @remarks
 * Split out of `ClientModelService` in M2a task 24, when the options gained their description,
 * example and default. An option reads its `type`, `description`, `example`, `default`, `read_env`
 * (as written: `default_env_prefix` never prefixes it), `nullable`, `server_variable` (task 25),
 * `auth.security_scheme` and `auth.role`. Every other option key is reported by `UnhonouredKeyReportService`.
 */
export class ClientOptionModelService {
  /**
   * @param keyPathService - writes the key path a refused value is reported at.
   */
  constructor(private readonly keyPathService: KeyPathService) {}

  /**
   * Builds every option, in the config's source order.
   *
   * @param context - the validated config, its key order and positions, and the collector, which
   *   receives a `Config/NotYetHonoured` Error for each `example` or `default` that is not a value of
   *   its option's `type`.
   * @returns the options.
   */
  buildOptions(context: ISdkModelBuildContext): IClientOptionModel[] {
    const options = context.config.client_settings?.opts ?? {};
    return context.keyOrder.listChildNames(['client_settings', 'opts']).flatMap((name) => {
      const option = options[name];
      return option === undefined ? [] : [this.toClientOption(name, option, context)];
    });
  }

  /**
   * Maps one option entry.
   *
   * @remarks
   * An option is required unless it says `nullable: true`. Stainless's rule for an option without
   * `nullable` is UNCONFIRMED (F10 target contract 2); ruling M2-Q37 (D79) keeps `nullable: false`
   * and an absent `nullable` as required, which F10 acceptance 2 relies on. A required option with a
   * `default` always resolves, so it never fails construction. An option that names a scheme supplies its `auth.role`, the
   * whole `value` when it has none.
   */
  private toClientOption(
    name: string,
    option: IClientOptionConfig,
    context: ISdkModelBuildContext,
  ): IClientOptionModel {
    const defaultValue = this.resolveOptionValue(name, option, 'default', context);
    return {
      name,
      type: primitiveKindByOptionType[option.type],
      environmentVariable: option.read_env ?? null,
      securitySchemeName: option.auth?.security_scheme ?? null,
      credentialRole:
        option.auth === undefined ? null : credentialRoleByConfigRole[option.auth.role ?? 'value'],
      isRequired: option.nullable !== true,
      description: option.description ?? null,
      example: this.resolveOptionValue(name, option, 'example', context),
      defaultValue,
      serverVariable: option.server_variable ?? null,
    };
  }

  /**
   * Resolves an option's `default` or `example` when it is a value of the option's `type`, and
   * reports it when it is not.
   *
   * @remarks
   * The config schema accepts any value for both keys. A value of another type, such as `v3` for an
   * `integer` option or an object, would not compile in a typed SDK, so it is refused with
   * `Config/NotYetHonoured` at its key and read as unset. Whether Stainless converts or rejects such a
   * value is UNCONFIRMED.
   */
  private resolveOptionValue(
    name: string,
    option: IClientOptionConfig,
    key: 'default' | 'example',
    context: ISdkModelBuildContext,
  ): ClientOptionValue | null {
    const value = option[key];
    if (value === undefined) {
      return null;
    }
    if (valueGuardByOptionType[option.type](value)) {
      return value;
    }
    const keyPath = this.keyPathService.format(['client_settings', 'opts', name, key]);
    context.collector.add({
      code: 'Config/NotYetHonoured',
      severity: DiagnosticSeverity.error,
      message: `${keyPath}: ${JSON.stringify(value)} is not honoured yet, because it is not a value of the option's type, ${option.type}.`,
      location: { spec: null, config: context.configDocument.positions.positionOf(keyPath) },
      target: null,
      fix: `Give ${keyPath} a ${option.type} value, or remove it.`,
    });
    return null;
  }
}
