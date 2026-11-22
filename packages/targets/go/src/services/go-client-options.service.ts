import {
  type IClientModel,
  type IClientOptionModel,
  type IEnvironmentModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import { isWrittenEnvironment } from '../constants/go-written-scope.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoCredentialOptionService } from './go-credential-option.service.js';
import type { GoNamingService } from './go-naming.service.js';

/**
 * Writes the `client-options` slot of `option/requestoption.go`: one function per environment and
 * one per client option, in the v2 shape of the reference SDK (H, hypeman-go v0.21.0, `8dd4897`).
 * The same code writes the v1 slot (K:option/requestoption.go:269-274@4b86a0d), so every rule below
 * applies to both surfaces.
 *
 * @remarks
 * - An environment's function sets the default base URL (H:option/requestoption.go:262-266@8dd4897).
 *   A config with several environments gets one function each, in config order, the first being the
 *   default `DefaultClientOptions` selects (L:option/requestoption.go:262-274@008aeaf,
 *   L:client.go:63@008aeaf). An environment whose URL holds a `{variable}` is not written, as no pin
 *   shows how the variable is filled (`GoBehaviourWarningService` warns of it); the first one is
 *   refused by `GoShapeFinderService`.
 * - A credential option does what its scheme says (`GoCredentialOptionService`). An option with no
 *   security scheme only stores its value, as a `PreRequestOptionFunc`
 *   (L:option/requestoption.go:284-291@008aeaf). The cause of the wrapper is UNCONFIRMED: it may be
 *   that the option has no scheme (L's `webhook_secret`; lithic-python's `auth_headers` sends only
 *   `api_key`, lithic-python _client.py:450-452), or that the option is read outside a request
 *   (L webhook.go:51 reads its options through `PreRequestOptions`; O's `WithAPIKey`, a query-key
 *   scheme, is also a `PreRequestOptionFunc`, O:option/requestoption.go:269-281@f279718).
 */
export class GoClientOptionsService {
  /**
   * @param goNamingService - names the options' fields and functions.
   * @param goCredentialOptionService - writes what a credential option sends.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly goCredentialOptionService: GoCredentialOptionService,
  ) {}

  /**
   * Writes every environment's function, then every option's.
   *
   * @param context - the SDK.
   * @returns the functions, blank-line separated, with no final newline: a slot's text replaces one
   *   whole line.
   */
  buildOptionFunctions(context: IGoSdkContext): string {
    const { client } = context.model;
    const blocks = [
      ...client.environments
        .filter(isWrittenEnvironment)
        .map((environment) => this.buildEnvironmentFunction(environment, context)),
      ...client.options.map((option) => this.buildOptionFunction(option, context)),
    ];
    return blocks.map((block) => block.join('\n')).join('\n\n');
  }

  /**
   * Types the `RequestConfig` field of each client option.
   *
   * @param client - the client model.
   * @returns the Go types, in option order.
   */
  listConfigFieldTypes(client: IClientModel): string[] {
    return client.options.map((option) =>
      this.goCredentialOptionService.toConfigFieldType(option, client),
    );
  }

  /**
   * Names the optional runtime files the SDK needs (`runtime/optional/`): `option/oauth.go` when a
   * scheme fetches an OAuth2 client-credentials token, `internal/requestconfig/idempotency.go`
   * when the client has an idempotency header.
   *
   * @param context - the SDK.
   * @returns the files' paths in the SDK.
   */
  listOptionalFilePaths(context: IGoSdkContext): string[] {
    const { client } = context.model;
    const isOAuth = client.securitySchemes.some(
      ({ kind, tokenUrl }) => kind === SecuritySchemeKind.oauth2 && tokenUrl !== null,
    );
    return [
      ...(isOAuth ? ['option/oauth.go'] : []),
      ...(client.idempotencyHeader === null ? [] : ['internal/requestconfig/idempotency.go']),
    ];
  }

  /**
   * The slot texts of the optional files.
   *
   * @param context - the SDK.
   * @returns `idempotency-header`: the constant naming the idempotency header, or an empty text.
   */
  buildOptionalSlots(context: IGoSdkContext): ReadonlyMap<string, string> {
    const header = context.model.client.idempotencyHeader;
    return new Map([
      [
        'idempotency-header',
        header === null ? '' : `const idempotencyHeader = ${JSON.stringify(header)}`,
      ],
    ]);
  }

  /**
   * The `request-defaults` slot of `NewRequestConfig`: the call that gives a request its idempotency
   * key (F12 contract 7), built into every request, the OAuth token request included, so the key
   * stays private. Empty without an idempotency header.
   *
   * @param context - the SDK.
   * @returns the slot's text.
   */
  buildRequestDefaults(context: IGoSdkContext): string {
    return context.model.client.idempotencyHeader === null
      ? ''
      : '\tif err := setIdempotencyKey(req); err != nil {\n\t\treturn nil, err\n\t}\n';
  }

  /** One environment's `WithEnvironment<Name>` function (H:option/requestoption.go:262-266@8dd4897). */
  private buildEnvironmentFunction(
    environment: IEnvironmentModel,
    context: IGoSdkContext,
  ): string[] {
    const functionName = this.goNamingService.toEnvironmentFunctionName(
      environment,
      context.namingContext,
    );
    const baseUrl = environment.baseUrl.endsWith('/')
      ? environment.baseUrl
      : `${environment.baseUrl}/`;
    return [
      `// ${functionName} returns a RequestOption that sets the current`,
      `// environment to be the "${environment.name}" environment. An environment specifies which base URL`,
      '// to use by default.',
      `func ${functionName}() RequestOption {`,
      `\treturn requestconfig.WithDefaultBaseURL("${baseUrl}")`,
      '}',
    ];
  }

  /** One client option's `With<Option>` function. */
  private buildOptionFunction(option: IClientOptionModel, context: IGoSdkContext): string[] {
    const { client } = context.model;
    const functionName = this.goNamingService.toOptionFunctionName(option, context.namingContext);
    const prelude = this.goCredentialOptionService.buildOptionPrelude(option, client);
    const wrapper = this.goCredentialOptionService.toWrapperName(option, client);
    return [
      `// ${functionName} returns a RequestOption that sets the client setting "${option.name}".`,
      `func ${functionName}(value string) RequestOption {`,
      ...(prelude === null ? [] : [prelude]),
      `	return requestconfig.${wrapper}(func(r *requestconfig.RequestConfig) error {`,
      ...this.goCredentialOptionService.buildOptionBody(option, context),
      '	})',
      '}',
    ];
  }
}
