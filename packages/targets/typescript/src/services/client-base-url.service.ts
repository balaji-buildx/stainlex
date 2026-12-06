import type {
  ICasingModel,
  IClientModel,
  IClientOptionModel,
  ISdkModel,
} from '@stainlex/sdk-model';

import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Fills the client base template's slots that decide the base URL: how the constructor resolves it
 * (`baseUrl`) and what `withOptions` carries to a copy (`withOptionsCarry`) (F10 target contracts
 * 3, 4, 5 and 8; D71).
 *
 * @remarks
 * Split out of `ClientClassService` in M2a task 25 for cohesion, when the base URL gained server
 * variables, the no-environments form and `withOptions`: it owns the slots that decide the base URL,
 * one slot writer per concern, as `ClientAuthHeaderService` owns the credentials. The constructor resolves the base URL from `baseURL` or
 * `<PREFIX>_BASE_URL`, else the chosen environment, else the first. Each `{var}` of the chosen
 * environment's URL is filled from the option whose `server_variable` names it, with
 * `encodeURIComponent`, and an unfilled one throws `<Client>Error`. With no environments, a base URL
 * is required, and construction throws `<Client>Error` without one (ruling M2-Q13, D79). Nothing
 * here performs I/O (contract 9).
 */
export class ClientBaseUrlService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases option names as the constructor binds them.
   */
  constructor(private readonly typeScriptNamingService: TypeScriptNamingService) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client, casing } = model;
    return [
      {
        slot: ClientBaseSlot.baseUrl,
        code:
          client.environments.length === 0
            ? this.renderRequiredBaseUrl(client)
            : this.renderEnvironmentBaseUrl(client, casing),
      },
      {
        slot: ClientBaseSlot.baseUrlOverridden,
        code: this.renderBaseUrlOverridden(client),
      },
      { slot: ClientBaseSlot.withOptionsCarry, code: this.renderWithOptionsCarry(client, casing) },
    ];
  }

  /**
   * Writes the body of `#baseURLOverridden`, which decides whether a call's `defaultBaseURL` may
   * replace the client's base URL: the base URL is not the selected environment's, as LI `a443d3c3`
   * `client.ts:607-609` writes it, with `||` as there and in the constructor's `baseUrl` fill, for the
   * one `production` environment, here against the first environment when none is chosen; with one
   * environment against its URL written in place (H `src/client.ts:287-289`, H-M7 10). A client
   * with no environments always got its base URL from
   * `baseURL`, so it is always overridden. With server variables the environment's URL is unfilled,
   * so the base URL never equals it: UNCONFIRMED, as no pinned SDK has both a variable and
   * `defaultBaseURL`.
   *
   * @param client - the client model, for its environments.
   * @returns the `baseUrlOverridden` fill.
   */
  private renderBaseUrlOverridden(client: IClientModel): string {
    const [defaultEnvironment] = client.environments;
    if (defaultEnvironment === undefined) {
      return 'return true;';
    }
    return client.environments.length === 1
      ? `return this.baseURL !== ${JSON.stringify(defaultEnvironment.baseUrl)};`
      : `return this.baseURL !== environments[this._options.environment || ${JSON.stringify(defaultEnvironment.name)}];`;
  }

  /**
   * Writes the base URL of a client with no environments: `baseURL`, or a `<Client>Error` naming
   * `<PREFIX>_BASE_URL` when it resolves to nothing (ruling M2-Q13).
   *
   * @param client - the client model, for its class name and environment-variable prefix.
   * @returns the `baseUrl` fill.
   */
  private renderRequiredBaseUrl(client: IClientModel): string {
    const prefix = client.environmentVariablePrefix;
    const message = `The ${prefix}_BASE_URL environment variable is missing or empty; either provide it, or instantiate the ${client.className} client with a baseURL option, like new ${client.className}({ baseURL: 'https://api.example.com' }).`;
    return [
      'if (!baseURL) {',
      `throw new Errors.${client.className}Error(${JSON.stringify(message)});`,
      '}',
      'this.baseURL = baseURL;',
    ].join('\n');
  }

  /**
   * Writes the Ambiguous URL check and the base URL: `baseURL`, else the environment given, else the
   * first one, with its server variables filled into the local `environmentURL`, which no option may
   * be named (`constructorOptionNames`). With one environment there is no `environment` option, so no
   * Ambiguous URL check, and the base URL falls back to that environment's URL written in place, as H
   * `src/client.ts:242` writes it (H-M7 10).
   *
   * @param client - the client model: its environments, options and prefix.
   * @param casing - the casing that names each option's binding.
   * @returns the `baseUrl` fill. Without server variables it is the one-line form.
   */
  private renderEnvironmentBaseUrl(client: IClientModel, casing: ICasingModel): string {
    const prefix = client.environmentVariablePrefix;
    const defaultEnvironment = JSON.stringify(client.environments[0]?.name ?? '');
    const ambiguousURL = JSON.stringify(
      `Ambiguous URL; The \`baseURL\` option (or ${prefix}_BASE_URL env var) and the \`environment\` option are given. If you want to use the environment you must pass baseURL: null`,
    );
    const variableOptions = client.options.filter(({ serverVariable }) => serverVariable !== null);
    const isSingleEnvironment = client.environments.length === 1;
    const ambiguousCheck = isSingleEnvironment
      ? []
      : [
          'if (baseURL && opts.environment) {',
          `throw new Errors.${client.className}Error(${ambiguousURL});`,
          '}',
        ];
    const environmentURL = isSingleEnvironment
      ? JSON.stringify(client.environments[0]?.baseUrl ?? '')
      : `environments[opts.environment || ${defaultEnvironment}]`;
    if (variableOptions.length === 0) {
      return [...ambiguousCheck, `this.baseURL = baseURL || ${environmentURL};`].join('\n');
    }
    return [
      ...ambiguousCheck,
      `let environmentURL: string = ${environmentURL};`,
      ...variableOptions.flatMap((option) => this.renderVariableFill(client, option, casing)),
      'this.baseURL = baseURL || environmentURL;',
    ].join('\n');
  }

  /**
   * Writes the fill of one server variable, used only when no base URL is given: its `{var}` in the
   * chosen environment's URL becomes the option's percent-encoded value, and throws `<Client>Error`
   * when the option has none. When two options name one `{var}`, the first fills it (UNCONFIRMED).
   *
   * @param client - the client model, for its error class.
   * @param option - an option with a `serverVariable`.
   * @param casing - the casing that names the option's binding.
   * @returns the lines of the fill.
   */
  private renderVariableFill(
    client: IClientModel,
    option: IClientOptionModel,
    casing: ICasingModel,
  ): string[] {
    const name = this.typeScriptNamingService.toOptionName(option, casing);
    const placeholder = `{${option.serverVariable ?? ''}}`;
    const placeholderLiteral = JSON.stringify(placeholder);
    const message = JSON.stringify(
      `The ${name} option is missing; the environment URL needs it for ${placeholder}. Give ${name}, or a baseURL.`,
    );
    return [
      `if (!baseURL && environmentURL.includes(${placeholderLiteral})) {`,
      `if (${name} === null || ${name} === undefined) {`,
      `throw new Errors.${client.className}Error(${message});`,
      '}',
      `environmentURL = environmentURL.split(${placeholderLiteral}).join(encodeURIComponent(${name}));`,
      '}',
    ];
  }

  /**
   * Writes what `withOptions` carries after `_options`: the base URL, unless it came from an
   * environment or the override names one, in which case `null` lets the copy resolve its own
   * without reading `<PREFIX>_BASE_URL` again (with one environment, the same rule with no
   * `environment` to inherit); the inherited environment, unless the override gives
   * a base URL, which then wins (ruling OD-21, UNCONFIRMED); then every option's resolved value.
   *
   * @remarks
   * AN 0.85.0 carries `baseURL` unconditionally (AN-M2a row 2), because Anthropic has no
   * environments; carried here, an environment's URL would make the copy throw Ambiguous URL and
   * would freeze its server variables (F10 contract 8, after lithic-node, S24).
   *
   * @param client - the client model: whether it has environments, and its options.
   * @param casing - the casing that names each option's field.
   * @returns the `withOptionsCarry` fill.
   */
  private renderWithOptionsCarry(client: IClientModel, casing: ICasingModel): string {
    const baseUrlCarry =
      client.environments.length === 0
        ? ['baseURL: this.baseURL,']
        : client.environments.length === 1
          ? ["baseURL: (this._options.baseURL ?? '') !== '' ? this.baseURL : null,"]
          : [
              "baseURL: options.environment === undefined && (this._options.baseURL ?? '') !== '' ? this.baseURL : null,",
              "environment: (options.baseURL ?? '') === '' ? this._options.environment : undefined,",
            ];
    return [
      ...baseUrlCarry,
      ...client.options.map((option) => {
        const name = this.typeScriptNamingService.toOptionName(option, casing);
        return `${name}: this.${name},`;
      }),
    ].join('\n');
  }
}
