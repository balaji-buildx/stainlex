import {
  BrowserState,
  type ClientOptionValue,
  type ICasingModel,
  type IClientModel,
  type IClientOptionModel,
  type ISdkModel,
} from '@stainlex/sdk-model';

import { apiErrorClassNames } from '../constants/api-error-class-names.constant.js';
import { toClientBaseClassName } from '../constants/runtime-placeholders.constant.js';
import { ClientBaseSlot } from '../enums/client-base-slot.enum.js';
import { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { IBrowserGuardTexts } from '../interfaces/i-browser-guard-texts.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import type { IClientBaseSlotWriter } from '../interfaces/i-client-base-slot-writer.js';
import type { IClientClassParts } from '../interfaces/i-client-class-parts.js';
import type { ITypeScriptDeclaration } from '../interfaces/i-typescript-declaration.js';
import type { ITypeScriptMember } from '../interfaces/i-typescript-member.js';
import type { TypeDeclarationService } from './type-declaration.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * The parts of the browser guard that only `dangerous_allow` writes: the opt-in the default message
 * and the doc comment name, the method's parameter, and the test of it before the runtime check.
 */
const browserOptInTexts: IBrowserGuardTexts = {
  message: ' If you accept that risk, construct it with `dangerouslyAllowBrowser: true`.',
  doc: ', unless the caller opted in with `dangerouslyAllowBrowser: true`',
  parameter: 'dangerouslyAllowBrowser: boolean | undefined',
  condition: 'dangerouslyAllowBrowser !== true && ',
};

/** The same parts under `disallow`, which has no opt-in: all empty. */
const browserNoOptInTexts: IBrowserGuardTexts = {
  message: '',
  doc: '',
  parameter: '',
  condition: '',
};

/** How many milliseconds make the second the template's retry delays are written in. */
const millisecondsPerSecond = 1000;

/**
 * Builds the client class of `src/client.ts`, `<Client> extends Base<Client>` under
 * `enable_treeshaking`, which holds the resources and the client's own methods, and fills the client
 * base template's slots for the constructor, the options' fields, the defaults, the idempotency
 * header and the statics (D71). Without tree shaking no `Base<Client>` is written: the client base
 * is the client class itself, and its resources and methods fill its `clientMembers` slot (H-M7 13).
 *
 * @remarks
 * Every default is baked in from the SDK model, never hard-coded here: the first environment, the
 * retry policy, the timeout and the idempotency header (F10, F12). The idempotency header is written
 * as the initial value of the `idempotencyHeader` field; that form is UNCONFIRMED, because the
 * reference SDK declares the field with no value (AN-M2a row 1). Construction never touches the
 * network, and a required option that resolves to nothing fails there, naming its environment
 * variable (F10 contract 2).
 */
export class ClientClassService implements IClientBaseSlotWriter {
  /**
   * @param typeScriptNamingService - cases option names.
   * @param typeDeclarationService - writes option types.
   * @param parts - the layout and method writers the client class collaborates with, and the
   *   renderer of its doc comments.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly typeDeclarationService: TypeDeclarationService,
    private readonly parts: IClientClassParts,
  ) {}

  /** {@inheritDoc IClientBaseSlotWriter.listSlotFills} */
  listSlotFills(model: ISdkModel): readonly IClientBaseSlotFill[] {
    const { client, casing } = model;
    const { maxRetries, initialDelayMs, maxDelayMs } = client.retryPolicy;
    const idempotencyHeaderInitializer =
      client.idempotencyHeader === null ? '' : ` = ${JSON.stringify(client.idempotencyHeader)}`;
    const optionNames = client.options.map((option) =>
      this.typeScriptNamingService.toOptionName(option, casing),
    );
    return [
      { slot: ClientBaseSlot.optionFields, code: this.renderOptionFields(client, casing) },
      { slot: ClientBaseSlot.constructorDoc, code: this.renderConstructorDoc(client, casing) },
      {
        slot: ClientBaseSlot.constructorOptions,
        code: [
          `baseURL = readEnv('${client.environmentVariablePrefix}_BASE_URL'),`,
          ...client.options.map((option) => `${this.renderOptionBinding(option, casing)},`),
        ].join('\n'),
      },
      {
        slot: ClientBaseSlot.requiredChecks,
        code: [
          ...client.options.flatMap((option) => this.renderRequiredCheck(client, option, casing)),
          ...this.renderBrowserGuardCall(client),
        ].join('\n'),
      },
      {
        slot: ClientBaseSlot.optionAssignments,
        code: optionNames.map((name) => `this.${name} = ${name};`).join('\n'),
      },
      {
        slot: ClientBaseSlot.idempotencyHeader,
        code: `protected idempotencyHeader?: string${idempotencyHeaderInitializer};`,
      },
      { slot: ClientBaseSlot.defaultTimeout, code: String(client.timeoutMs) },
      { slot: ClientBaseSlot.defaultMaxRetries, code: String(maxRetries) },
      {
        slot: ClientBaseSlot.initialRetryDelay,
        code: String(initialDelayMs / millisecondsPerSecond),
      },
      { slot: ClientBaseSlot.maxRetryDelay, code: String(maxDelayMs / millisecondsPerSecond) },
      { slot: ClientBaseSlot.logEnvName, code: `'${client.environmentVariablePrefix}_LOG'` },
      { slot: ClientBaseSlot.browserGuard, code: this.renderBrowserGuard(client) },
      {
        slot: ClientBaseSlot.statics,
        code: client.isTreeShakable ? '' : this.renderStatics(client),
      },
      {
        slot: ClientBaseSlot.clientClassDoc,
        code: client.isTreeShakable
          ? null
          : this.parts.sourceFileRendererService
              .renderDocComment(this.buildClassDocComment(client))
              .trimEnd(),
      },
      {
        slot: ClientBaseSlot.clientMembers,
        code: client.isTreeShakable ? '' : this.renderClientMembers(model),
      },
    ];
  }

  /**
   * Writes the client class's own members into the client base, which without `enable_treeshaking`
   * is the client class itself (H, I, G, K, C, F and OA `cf810ed5`, H-M7 13): one property per
   * written top-level resource, then the client's own written methods, each member its own paragraph.
   *
   * @param model - the SDK model.
   * @returns the members, or `''` when the client has none.
   */
  private renderClientMembers(model: ISdkModel): string {
    return this.buildClientMembers(model)
      .map(
        ({ docComment, code }) =>
          `${this.parts.sourceFileRendererService.renderDocComment(docComment)}${code}`,
      )
      .join('\n\n');
  }

  /**
   * Declares the client class, which extends the filled client base under `enable_treeshaking`.
   *
   * @param model - the SDK model.
   * @returns the exported class declaration: with `enable_treeshaking` the statics first, which then
   *   sit on this class and not on the base (`src/client.ts:875-882@e335bef`); one property per
   *   written top-level resource; then the client's own written methods.
   */
  buildClientClassDeclaration(model: ISdkModel): ITypeScriptDeclaration {
    const { client } = model;
    return {
      kind: TypeScriptDeclarationKind.class,
      name: client.className,
      isExported: true,
      docComment: this.buildClassDocComment(client),
      heritage: toClientBaseClassName(client),
      members: [
        ...(client.isTreeShakable ? [{ docComment: null, code: this.renderStatics(client) }] : []),
        ...this.buildClientMembers(model),
      ],
      initializer: null,
    };
  }

  /**
   * Lists the client class's own members: one property per written top-level resource, then the
   * client's own written methods.
   */
  private buildClientMembers(model: ISdkModel): ITypeScriptMember[] {
    return [
      ...this.parts.resourceLayoutService
        .listWrittenResources(model)
        .filter(({ names }) => names.length === 1)
        .map(({ className, propertyPath }) => ({
          docComment: null,
          code: `${propertyPath.join('.')}: API.${className} = new API.${className}(this);`,
        })),
      ...this.buildClientMethodMembers(model),
    ];
  }

  /**
   * Writes an option's value type, without `| null`.
   *
   * @param option - a client option.
   * @returns the TypeScript type, for example `string`.
   */
  renderOptionType(option: IClientOptionModel): string {
    return this.typeDeclarationService.renderPrimitive(option.type);
  }

  /**
   * Writes the type an option's field holds once the client is built: its value type, with
   * `| null` for a `nullable: true` option, which the caller may set to `null` even when it has a
   * `default`. A required option is checked at construction, or always resolves to its `default`.
   *
   * @param option - a client option.
   * @returns the TypeScript type, for example `string | null`.
   */
  renderOptionFieldType(option: IClientOptionModel): string {
    return `${this.renderOptionType(option)}${option.isRequired ? '' : ' | null'}`;
  }

  /**
   * Writes the client's own methods, `client.health()`, which call its HTTP helpers directly.
   */
  private buildClientMethodMembers(model: ISdkModel): ITypeScriptMember[] {
    return this.parts.resourceLayoutService
      .listWrittenMethods(model.client.methods)
      .map((method) =>
        this.parts.resourceMethodService.buildMethodMember(
          { path: 'client', clientReference: 'this', defaultHeaders: [] },
          method,
          model,
        ),
      );
  }

  /**
   * The class's own description, shared by the client class and the constructor's doc comment.
   */
  private buildClassDocComment(client: IClientModel): string {
    return `The ${client.className} API client. Each resource of the API is a property of the client.`;
  }

  /**
   * Writes the constructor's doc comment: one `@param` per option, with the environment variable it
   * defaults to, then the options every client has, with their defaults from the SDK model. With no
   * environments there is no `environment` option, and `baseURL` is required (ruling M2-Q13).
   */
  private renderConstructorDoc(client: IClientModel, casing: ICasingModel): string {
    const baseUrlEnvironment = `process.env['${client.environmentVariablePrefix}_BASE_URL']`;
    const [defaultEnvironment] = client.environments;
    const parameterDocs = [
      ...client.options.map((option) => {
        const fallback = this.renderOptionDocDefault(option);
        return `@param {${this.renderOptionFieldType(option)} | undefined} [opts.${this.typeScriptNamingService.toOptionName(option, casing)}${fallback}]`;
      }),
      ...(defaultEnvironment === undefined
        ? [
            `@param {string} [opts.baseURL=${baseUrlEnvironment}] - The base URL requests are sent to; required when that variable is unset.`,
          ]
        : client.environments.length === 1
          ? [
              `@param {string} [opts.baseURL=${baseUrlEnvironment} ?? ${defaultEnvironment.baseUrl}] - Override the default base URL for the API.`,
            ]
          : [
              `@param {Environment} [opts.environment=${defaultEnvironment.name}] - The named environment to send requests to.`,
              `@param {string} [opts.baseURL=${baseUrlEnvironment} ?? ${defaultEnvironment.baseUrl}] - A base URL to use instead of the environment's.`,
            ]),
      `@param {number} [opts.timeout=${client.timeoutMs}] - The time limit on each attempt, in milliseconds.`,
      '@param {MergedRequestInit} [opts.fetchOptions] - Extra `RequestInit` options passed to every `fetch` call.',
      '@param {Fetch} [opts.fetch] - The `fetch` function requests are sent with.',
      `@param {number} [opts.maxRetries=${client.retryPolicy.maxRetries}] - How many times a transient failure is retried.`,
      '@param {HeadersLike} opts.defaultHeaders - Headers sent with every request.',
      '@param {Record<string, string | undefined>} opts.defaultQuery - Query parameters sent with every request.',
      ...(client.browser.state === BrowserState.dangerousAllow
        ? [
            '@param {boolean} [opts.dangerouslyAllowBrowser=false] - Lets the client be constructed in a browser-like environment.',
          ]
        : []),
    ];
    return this.parts.sourceFileRendererService
      .renderDocComment(`${this.buildClassDocComment(client)}\n\n${parameterDocs.join('\n')}`)
      .trimEnd();
  }

  /**
   * Writes one instance field per option, `null` when an optional option is unset.
   */
  private renderOptionFields(client: IClientModel, casing: ICasingModel): string {
    return client.options
      .map(
        (option) =>
          `${this.typeScriptNamingService.toOptionName(option, casing)}: ${this.renderOptionFieldType(option)};`,
      )
      .join('\n');
  }

  /**
   * Writes an option's destructuring binding, which resolves an option the caller leaves out from
   * its environment variable, then its `default` (F10 target contract 1): `apiVersion =
   * readEnv('ACME_VERSION') ?? 'v3'`. An optional option without a `default` falls back to `null`;
   * a required one to `undefined`, which its construction check reports.
   */
  private renderOptionBinding(option: IClientOptionModel, casing: ICasingModel): string {
    const name = this.typeScriptNamingService.toOptionName(option, casing);
    const fallbacks = [
      ...(option.environmentVariable === null ? [] : [`readEnv('${option.environmentVariable}')`]),
      ...this.listValueFallbacks(option).map((value) => JSON.stringify(value)),
    ];
    return fallbacks.length === 0 ? name : `${name} = ${fallbacks.join(' ?? ')}`;
  }

  /**
   * Lists the value an option falls back to after its environment variable: its `default`, else
   * `null` for an optional option, else nothing.
   */
  private listValueFallbacks(option: IClientOptionModel): Array<ClientOptionValue | null> {
    if (option.defaultValue !== null) {
      return [option.defaultValue];
    }
    return option.isRequired ? [] : [null];
  }

  /**
   * Writes what an option's `@param` says it defaults to, the same chain its binding resolves: its
   * environment variable, then its `default` or the `null` of an optional option, as
   * `=process.env['ACME_VERSION'] ?? v3`, after the reference SDK's `?? null` (AN-M2a row 21). It
   * is nothing when the option has none of them.
   */
  private renderOptionDocDefault(option: IClientOptionModel): string {
    const fallbacks = [
      ...(option.environmentVariable === null
        ? []
        : [`process.env['${option.environmentVariable}']`]),
      ...this.listValueFallbacks(option).map((value) => String(value)),
    ];
    return fallbacks.length === 0 ? '' : `=${fallbacks.join(' ?? ')}`;
  }

  /**
   * Writes the construction-time check of a required option, naming its environment variable. An
   * option with a `default` always resolves, so it gets none.
   */
  private renderRequiredCheck(
    client: IClientModel,
    option: IClientOptionModel,
    casing: ICasingModel,
  ): string[] {
    if (!option.isRequired || option.defaultValue !== null) {
      return [];
    }
    const name = this.typeScriptNamingService.toOptionName(option, casing);
    const example = `new ${client.className}({ ${name}: 'My ${client.className} ${this.typeScriptNamingService.toTitleWords(option.name, casing)}' })`;
    const message =
      option.environmentVariable === null
        ? `The ${name} option is missing; instantiate the ${client.className} client with it, like ${example}.`
        : `The ${option.environmentVariable} environment variable is missing or empty; either provide it, or instantiate the ${client.className} client with an ${name} option, like ${example}.`;
    return [
      `if (${name} === undefined) {`,
      `throw new Errors.${client.className}Error(${JSON.stringify(message)});`,
      '}',
    ];
  }

  /**
   * Writes the constructor's call of `#assertBrowserAllowed`, after the required checks: with the
   * caller's `dangerouslyAllowBrowser` under `dangerous_allow`, with nothing under `disallow`, and
   * not at all under `allow`, whose client has no such method (F21 acceptance 6, M2c task 117).
   * `opts.dangerouslyAllowBrowser` is read, never destructured, so `_options` keeps it and a
   * `withOptions` copy built in a browser passes the check too.
   */
  private renderBrowserGuardCall(client: IClientModel): string[] {
    switch (client.browser.state) {
      case BrowserState.allow:
        return [];
      case BrowserState.disallow:
        return ['this.#assertBrowserAllowed();'];
      case BrowserState.dangerousAllow:
        return ['this.#assertBrowserAllowed(opts.dangerouslyAllowBrowser);'];
    }
  }

  /**
   * Writes the `browserGuard` slot: the private `#assertBrowserAllowed` method, which throws
   * `<Client>Error` in a browser-like environment, under `dangerous_allow` only when the caller did
   * not pass `dangerouslyAllowBrowser: true`. It is empty under `allow` (F21 acceptance 6, M2c task
   * 117).
   *
   * @remarks
   * The error text is `browser.message` when the config sets one, else stainlex's own, which names
   * the risk and, under `dangerous_allow`, the opt-in. Stainless's default text is UNCONFIRMED; the
   * reference SDK's is not copied.
   */
  private renderBrowserGuard(client: IClientModel): string {
    const { state, message } = client.browser;
    if (state === BrowserState.allow) {
      return '';
    }
    const isDangerousAllow = state === BrowserState.dangerousAllow;
    const optIn = isDangerousAllow ? browserOptInTexts : browserNoOptInTexts;
    const defaultMessage = `The ${client.className} client refuses to run in a browser-like environment, because every user of the page could read the credentials it sends.${optIn.message}`;
    const doc = this.parts.sourceFileRendererService.renderDocComment(
      `Refuses construction in a browser-like environment, where every user of the page could read the\nclient's credentials${optIn.doc}.`,
    );
    return [
      `${doc}#assertBrowserAllowed(${optIn.parameter}): void {`,
      `if (${optIn.condition}isRunningInBrowser()) {`,
      `throw new Errors.${client.className}Error(${JSON.stringify(message ?? defaultMessage)});`,
      '}',
      '}',
    ].join('\n');
  }

  /**
   * Writes the static members: the class itself and every error class.
   */
  private renderStatics(client: IClientModel): string {
    const errorClassNames = [`${client.className}Error`, ...apiErrorClassNames];
    return [
      `static ${client.className} = this;`,
      '',
      ...errorClassNames.map(
        (errorClassName) => `static ${errorClassName} = Errors.${errorClassName};`,
      ),
    ].join('\n');
  }
}
