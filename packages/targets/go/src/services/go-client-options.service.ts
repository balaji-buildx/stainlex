import {
  type IClientOptionModel,
  type IEnvironmentModel,
  SecuritySchemeKind,
} from '@stainlex/sdk-model';

import { isWrittenEnvironment } from '../constants/go-written-scope.constant.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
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
 * - A bearer option stores its value and sets `authorization` (H:option/requestoption.go:270-275@8dd4897;
 *   A:option/requestoption.go:279-285@80df704).
 * - An option with no security scheme only stores its value, as a `PreRequestOptionFunc`
 *   (L:option/requestoption.go:284-291@008aeaf). The cause of the wrapper is UNCONFIRMED: it may be
 *   that the option has no scheme (L's `webhook_secret`; lithic-python's `auth_headers` sends only
 *   `api_key`, lithic-python _client.py:450-452), or that the option is read outside a request
 *   (L webhook.go:51 reads its options through `PreRequestOptions`; O's `WithAPIKey`, a query-key
 *   scheme, is also a `PreRequestOptionFunc`, O:option/requestoption.go:268-280). Task 458 must not
 *   build on the first reading alone.
 * - A credential of any other scheme kind stores its value and sends nothing: how it is sent is
 *   task 458's, and `GoBehaviourWarningService` warns of it.
 */
export class GoClientOptionsService {
  /**
   * @param goNamingService - names the options' fields and functions.
   */
  constructor(private readonly goNamingService: GoNamingService) {}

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
    const { namingContext } = context;
    const fieldName = this.goNamingService.toExportedName(option.name, namingContext);
    const functionName = this.goNamingService.toOptionFunctionName(option, namingContext);
    const scheme = client.securitySchemes.find(({ name }) => name === option.securitySchemeName);
    const isBearer = scheme?.kind === SecuritySchemeKind.bearer;
    const wrapper = scheme === undefined ? 'PreRequestOptionFunc' : 'RequestOptionFunc';
    const keyword = scheme?.authKeyword ?? 'Bearer';
    return [
      `// ${functionName} returns a RequestOption that sets the client setting "${option.name}".`,
      `func ${functionName}(value string) RequestOption {`,
      `\treturn requestconfig.${wrapper}(func(r *requestconfig.RequestConfig) error {`,
      `\t\tr.${fieldName} = value`,
      isBearer
        ? `\t\treturn r.Apply(WithHeader("authorization", fmt.Sprintf("${keyword} %s", r.${fieldName})))`
        : '\t\treturn nil',
      '\t})',
      '}',
    ];
  }
}
