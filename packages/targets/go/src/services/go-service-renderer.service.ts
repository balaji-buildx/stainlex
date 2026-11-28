import type { IMethodModel, IResourceModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goPaginationPackageName } from '../constants/go-pagination.constant.js';
import {
  noResponseResult,
  prependResourceHeaders,
  toDecodedResult,
  toOptionsMergeLine,
  toPagedResult,
} from '../constants/go-method-result.constant.js';
import { isStreamOnly } from '../constants/go-streaming.constant.js';
import { goOptionsMemberName, goTarget } from '../constants/go-target.constant.js';
import {
  findRawBody,
  goRawBodyArgumentName,
  isRawResponse,
  listRawBodyImports,
  toRawBodyOptionLines,
  toRawResponseResult,
} from '../constants/go-raw-content.constant.js';
import {
  hasSecuritySelection,
  isParamsArgumentSent,
  listBodyFields,
  listV1ParamsFields,
  listHeaderFields,
  listParamsFields,
  listPathArguments,
  listWrittenMethods,
  requireHttpMethodConstant,
  toParamsArgumentName,
} from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoMethodArguments } from '../interfaces/i-go-method-arguments.js';
import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';
import type { IGoServiceRendererParts } from '../interfaces/i-go-service-renderer-parts.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';

/** A path template's parameter, `{name}`, which `fmt.Sprintf` fills with `%s`. */
const pathParameterPattern = /\{[^}]+\}/g;

/**
 * Writes the head of a resource file on both surfaces: its service and its methods. The reproduced
 * vintages write them alike, H (hypeman-go `8dd4897`) on v2 and O (OneBusAway `f279718`) on v1,
 * which L (lithic-go `008aeaf`) shares, but for two things: v1 holds the service by pointer, and
 * each surface has its own rule for a method's result type.
 *
 * @remarks
 * - **Service** (H:health.go:16-33@8dd4897; O:agency.go:18-35@f279718; L:card.go:28-48@008aeaf,
 *   less its sub-services): the doc paragraph, `type … struct { Options []option.RequestOption }`,
 *   and a constructor that sets `r.Options = opts`; it returns `(r …Service)` from `r = …Service{}`
 *   on v2 and `(r *…Service)` from `r = &…Service{}` on v1.
 * - **Method** (H:image.go:42-80@8dd4897; O:agency.go:38-47@f279718; L:card.go:64-73@008aeaf):
 *   the options merged with `opts = slices.Concat(r.Options, opts)`, a method's own request
 *   defaults between the two (`toOptionsMergeLine`); each path argument refused
 *   when empty, naming its wire name; the path relative to the base URL through `fmt.Sprintf` with
 *   no escaping; then `requestconfig.ExecuteNewRequest` and `return res, err`. A method with no
 *   response prepends an `Accept` header of any type and returns only `err`
 *   (L:authrulev2.go:106-116@008aeaf). K's older v1 vintage merges with
 *   `append(r.Options[:], opts...)` and returns bare (K:audience.go:38-47@4b86a0d), a vintage
 *   difference, not written.
 * - A method with body fields takes `body <Prefix><Method>Params` (L:card.go:80@008aeaf); on v2,
 *   one with only query fields takes `query <Prefix><Method>Params` (H:volume.go:54@8dd4897), which
 *   `requestconfig` encodes through its `URLQuery` (task 449).
 * - **Header fields** (v2, task 450): each item of a header list is added through
 *   `option.WithHeaderAdd` before the options merge (A:betamessage.go:55-58@80df704). Beside body
 *   or query fields the argument is `params`; alone it is `query` on a GET and `body` otherwise, and
 *   `nil` is sent in its place (A:betafile.go:74-85, 90-101@80df704); see `toParamsArgumentName`.
 * - **Paged method** (A:messagebatch.go:83-106@80df704; L:card.go:92-112@008aeaf): `var raw`, the
 *   header loops, the options merged, then `option.WithResponseInto(&raw)` prepended; the request is
 *   built with `NewRequestConfig`, run with `Execute`, and the page handed its config and `raw`
 *   through `SetPageConfig`. `<Method>AutoPaging` follows it and wraps it in the scheme auto-pager.
 * - **Streaming method** (v2, task 456): `<Method>Streaming`, after the method when a param switches
 *   it, alone when the method always streams; its result is `GoStreamingMethodService`'s.
 * - **Raw content** (v2, task 457): a binary or text response is returned as the
 *   `*http.Response`, with an `Accept` header prepended (A:betafile.go:90-101@80df704); a binary or
 *   text body is a positional `body io.Reader` sent through `option.WithRequestBody`
 *   (H:volume.go:76-82@8dd4897). See `go-raw-content.constant.ts`.
 * - O documents each method with its operation's description (O:agency.go:37@f279718); the SDK
 *   model carries none, so no method doc is written.
 */
export class GoServiceRenderer {
  /**
   * @param parts - the naming, type, source and pagination services.
   */
  constructor(private readonly parts: IGoServiceRendererParts) {}

  /**
   * Writes a resource's service and its methods.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK, whose surface decides the pointer and the result types.
   * @returns the declarations, in method order, without a trailing newline.
   * @throws UnwritableSdkModelException when a method's verb or response is one the surface does
   *   not write (a missed shape).
   */
  renderService(resource: IResourceModel, context: IGoSdkContext): string {
    return [
      this.renderServiceType(resource, context),
      ...listWrittenMethods(resource.methods).flatMap((method) => [
        ...(isStreamOnly(method)
          ? []
          : [this.renderMethod(resource, method, context, this.toMethodResult(method, context))]),
        ...(method.streaming === null
          ? []
          : [
              this.renderMethod(
                resource,
                method,
                context,
                this.parts.goStreamingMethodService.toResult(method, context),
              ),
            ]),
        ...(method.pagination === null
          ? []
          : [this.renderAutoPagingMethod(resource, method, context)]),
      ]),
    ].join('\n\n');
  }

  /**
   * The packages a resource's service section uses (O:agency.go:5-15@f279718): the service always
   * names `option`; a method also uses `context`, `net/http`, `slices` and `requestconfig`, a path
   * argument `errors` and `fmt`, and a v2 header field `fmt` (A:betamessage.go:56@80df704).
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK.
   * @returns the import paths, unsorted.
   */
  listImports(resource: IResourceModel, context: IGoSdkContext): string[] {
    const methods = listWrittenMethods(resource.methods);
    const hasPathArguments = methods.some((method) => listPathArguments(method).length > 0);
    const hasHeaderFields =
      context.namingContext.surface === GoSurface.v2 &&
      methods.some((method) => listHeaderFields(method).length > 0);
    const { modulePath } = context;
    return [
      ...(methods.length > 0
        ? ['context', 'net/http', 'slices', `${modulePath}/internal/requestconfig`]
        : []),
      ...(methods.some(({ pagination }) => pagination !== null)
        ? [`${modulePath}/packages/${goPaginationPackageName}`]
        : []),
      ...(hasPathArguments ? ['errors', 'fmt'] : []),
      ...listRawBodyImports(methods, context.namingContext.surface),
      ...(hasHeaderFields ? ['fmt'] : []),
      ...(methods.some(({ requestDefaults }) => (requestDefaults?.timeoutMs ?? null) !== null)
        ? ['time']
        : []),
      ...this.parts.goStreamingMethodService.listImports(methods, modulePath),
      `${modulePath}/option`,
    ];
  }

  /** The service struct and its constructor, by pointer on v1 (O:agency.go:31-35@f279718). */
  private renderServiceType(resource: IResourceModel, context: IGoSdkContext): string {
    const { namingContext } = context;
    const serviceName = this.parts.goNamingService.toServiceName(resource.name, namingContext);
    const constructorName = this.parts.goNamingService.toServiceConstructorName(
      resource.name,
      namingContext,
    );
    const isPointer = namingContext.surface === GoSurface.v1;
    return [
      ...this.parts.goSourceService.wrapComment(
        `${serviceName} contains methods and other services that help with interacting with the ${context.packageName} API.\n\nNote, unlike clients, this service does not read variables from the environment automatically. You should not instantiate this service directly, and instead use the [${constructorName}] method instead.`,
        '',
      ),
      `type ${serviceName} struct {`,
      `\t${goOptionsMemberName} []option.RequestOption`,
      '}',
      '',
      ...this.parts.goSourceService.wrapComment(
        `${constructorName} generates a new service that applies the given options to each request. These options are applied after the parent client's options (if there is one), and before any request-specific options.`,
        '',
      ),
      `func ${constructorName}(opts ...option.RequestOption) (r ${isPointer ? '*' : ''}${serviceName}) {`,
      `\tr = ${isPointer ? '&' : ''}${serviceName}{}`,
      `\tr.${goOptionsMemberName} = opts`,
      '\treturn',
      '}',
    ].join('\n');
  }

  /**
   * One method (H:image.go:42-80@8dd4897; O:agency.go:38-47@f279718), or a streaming method
   * (A:message.go:81-91@80df704; H:build.go:83-97@8dd4897), by how it reads its result.
   */
  private renderMethod(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
    result: IGoMethodResult,
  ): string {
    const { namingContext } = context;
    const serviceName = this.parts.goNamingService.toServiceName(resource.name, namingContext);
    const pathArguments = listPathArguments(method);
    const argumentNames = pathArguments.map(({ name }) =>
      this.parts.goNamingService.toLocalName(name, namingContext),
    );
    const paramsArgument = this.toParamsArgument(method, namingContext.surface);
    const { declarations } = this.toMethodArguments(resource, method, context);
    const parameters = [...declarations, 'opts ...option.RequestOption'];
    const methodName = `${this.parts.goNamingService.toMethodName(method.name, namingContext)}${result.methodNameSuffix}`;
    return [
      `func (r *${serviceName}) ${methodName}(${parameters.join(', ')}) ${result.signature} {`,
      ...result.declarationLines,
      ...this.renderHeaderLoops(method, paramsArgument, context),
      toOptionsMergeLine(method),
      ...toRawBodyOptionLines(method, namingContext.surface),
      ...this.renderSecurityLines(method, context),
      ...prependResourceHeaders(result.preludeLines, resource.defaultHeaders),
      ...pathArguments.flatMap((parameter, index) => [
        `\tif ${argumentNames[index] ?? ''} == "" {`,
        `\t\terr = errors.New("missing required ${parameter.wireName} parameter")`,
        `\t\t${result.errorReturn}`,
        '\t}',
      ]),
      `\tpath := ${this.toPathExpression(method.path, argumentNames)}`,
      ...this.renderRequest(method, paramsArgument, result),
      '}',
    ].join('\n');
  }

  /**
   * Under per-endpoint security, the line that gives the request its operation's security
   * alternatives (F11 contract 5). It is the last option, so every credential option, the client's
   * and the call's, is applied before `requestconfig.WithSecurity` picks the first alternative
   * whose credentials are set. An operation with no effective security sends `{}`, nothing. Scopes
   * are sorted and de-duplicated, as the token cache keys them. No pinned Go SDK selects per
   * endpoint, so the line departs from H's method body (UNCONFIRMED); `requestconfig` is internal,
   * so it adds no public shape.
   */
  private renderSecurityLines(method: IMethodModel, context: IGoSdkContext): string[] {
    if (!hasSecuritySelection(context.model.client)) {
      return [];
    }
    const alternatives =
      method.securityAlternatives.length === 0 ? [[]] : method.securityAlternatives;
    const literals = alternatives.map((alternative) => {
      const entries = alternative.map(({ schemeName, scopes }) => {
        const sorted = [...new Set(scopes)].sort().map((scope) => JSON.stringify(scope));
        const value = sorted.length === 0 ? 'nil' : `{${sorted.join(', ')}}`;
        return `${JSON.stringify(schemeName)}: ${value}`;
      });
      return `requestconfig.SecurityAlternative{${entries.join(', ')}}`;
    });
    return [`\topts = append(opts, requestconfig.WithSecurity(${literals.join(', ')}))`];
  }

  /**
   * The request and the return: `ExecuteNewRequest` for an unpaged method, `NewRequestConfig` then
   * `Execute` and `SetPageConfig` for a paged one (A:messagebatch.go:88-100@80df704).
   */
  private renderRequest(
    method: IMethodModel,
    paramsArgument: string | null,
    result: IGoMethodResult,
  ): string[] {
    const call = `ctx, ${requireHttpMethodConstant(method)}, path, ${this.toSentArgument(method, paramsArgument)}, ${result.destination}, opts...`;
    if (!result.isPaged) {
      return [`\terr = requestconfig.ExecuteNewRequest(${call})`, result.finalReturn];
    }
    return [
      `\tcfg, err := requestconfig.NewRequestConfig(${call})`,
      '\tif err != nil {',
      '\t\treturn nil, err',
      '\t}',
      '\terr = cfg.Execute()',
      '\tif err != nil {',
      '\t\treturn nil, err',
      '\t}',
      '\tres.SetPageConfig(cfg, raw)',
      result.finalReturn,
    ];
  }

  /** A paged method's twin that pages through every item (A:messagebatch.go:105-107@80df704). */
  private renderAutoPagingMethod(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
  ): string {
    const serviceName = this.parts.goNamingService.toServiceName(
      resource.name,
      context.namingContext,
    );
    const methodName = this.parts.goNamingService.toMethodName(method.name, context.namingContext);
    const { declarations, names } = this.toMethodArguments(resource, method, context);
    const paged = this.parts.paginationSchemeService.toPagedTypes(method, context);
    const autoPagingName = this.parts.paginationSchemeService.toAutoPagingMethodName(
      method,
      context,
    );
    const parameters = [...declarations, 'opts ...option.RequestOption'].join(', ');
    const call = [...names, 'opts...'].join(', ');
    return [
      `func (r *${serviceName}) ${autoPagingName}(${parameters}) *${paged.autoPagerType} {`,
      `\treturn ${paged.autoPagerConstructor}(r.${methodName}(${call}))`,
      '}',
    ].join('\n');
  }

  /** A method's arguments before its options: the context, the path arguments and the params. */
  private toMethodArguments(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
  ): IGoMethodArguments {
    const { namingContext } = context;
    const argumentNames = listPathArguments(method).map(({ name }) =>
      this.parts.goNamingService.toLocalName(name, namingContext),
    );
    const paramsArgument = this.toParamsArgument(method, namingContext.surface);
    const paramsTypeName = this.parts.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      namingContext,
    );
    const rawBodyName =
      findRawBody(method, namingContext.surface) === null ? null : goRawBodyArgumentName;
    return {
      declarations: [
        'ctx context.Context',
        ...argumentNames.map((name) => `${name} string`),
        ...(rawBodyName === null ? [] : [`${rawBodyName} io.Reader`]),
        ...(paramsArgument === null ? [] : [`${paramsArgument} ${paramsTypeName}`]),
      ],
      names: [
        'ctx',
        ...argumentNames,
        ...(rawBodyName === null ? [] : [rawBodyName]),
        ...(paramsArgument === null ? [] : [paramsArgument]),
      ],
    };
  }

  /**
   * A method's params argument name, or `null` when it has none: on v1 `body` for JSON body fields;
   * on v2 `body` or `query` by its params fields (task 449).
   */
  private toParamsArgument(method: IMethodModel, surface: GoSurface): string | null {
    if (surface === GoSurface.v1) {
      if (listV1ParamsFields(method).length === 0) {
        return null;
      }
      return listBodyFields(method).length > 0 ? 'body' : 'query';
    }
    return listParamsFields(method).length > 0 ? toParamsArgumentName(method) : null;
  }

  /**
   * The loops that add each item of a v2 header list as a header of its own
   * (A:betamessage.go:55-57@80df704); none on v1, which refuses headers.
   */
  private renderHeaderLoops(
    method: IMethodModel,
    paramsArgument: string | null,
    context: IGoSdkContext,
  ): string[] {
    const { namingContext } = context;
    if (paramsArgument === null || namingContext.surface === GoSurface.v1) {
      return [];
    }
    return listHeaderFields(method).flatMap(({ name, wireName }) => [
      `\tfor _, v := range ${paramsArgument}.${this.parts.responseTypeService.toFieldName(name, context)} {`,
      `\t\topts = append(opts, option.WithHeaderAdd("${wireName}", fmt.Sprintf("%v", v)))`,
      '\t}',
    ]);
  }

  /**
   * What a method sends `requestconfig` as its params: the argument, or `nil` when it has none or
   * holds header fields alone.
   */
  private toSentArgument(method: IMethodModel, paramsArgument: string | null): string {
    return paramsArgument !== null && isParamsArgumentSent(method) ? paramsArgument : 'nil';
  }

  /**
   * How a method reads its result: a decoded response (L:card.go:64-73@008aeaf), or only an error
   * with an `Accept` header of any type (H:image.go:58-80@8dd4897; L:authrulev2.go:106-116@008aeaf).
   * The result type is the surface's: `ResponseTypeService` on v2, `V1TypeService` on v1.
   *
   * @throws UnwritableSdkModelException when the surface cannot write the response (a missed shape).
   */
  private toMethodResult(method: IMethodModel, context: IGoSdkContext): IGoMethodResult {
    if (method.pagination !== null) {
      return toPagedResult(
        this.parts.paginationSchemeService.toPagedTypes(method, context).pageType,
      );
    }
    if (isRawResponse(method, context.namingContext.surface)) {
      return toRawResponseResult(method);
    }
    const resultType =
      context.namingContext.surface === GoSurface.v1
        ? this.parts.v1TypeService.toMethodResultType(method, context)
        : this.parts.responseTypeService.toMethodResultType(method, context);
    if (resultType === undefined) {
      throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its response');
    }
    return resultType === null ? noResponseResult : toDecodedResult(resultType);
  }

  /**
   * The path, relative to the base URL: a string literal, or `fmt.Sprintf` with one `%s` per path
   * argument in path order, with no escaping (go-output-observed-v1, "Query, multipart and path";
   * O:agency.go:44@f279718).
   */
  private toPathExpression(path: string, argumentNames: readonly string[]): string {
    const relativePath = path.replace(/^\//, '');
    if (argumentNames.length === 0) {
      return `"${relativePath}"`;
    }
    const format = relativePath.replaceAll('%', '%%').replace(pathParameterPattern, '%s');
    return `fmt.Sprintf("${format}", ${argumentNames.join(', ')})`;
  }
}
