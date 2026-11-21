import type { IMethodModel, IResourceModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goOptionsMemberName, goTarget } from '../constants/go-target.constant.js';
import {
  isParamsArgumentSent,
  listBodyFields,
  listHeaderFields,
  listParamsFields,
  listPathArguments,
  listWrittenMethods,
  requireHttpMethodConstant,
  toParamsArgumentName,
} from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoSourceService } from './go-source.service.js';
import type { ResponseTypeService } from './response-type.service.js';
import type { V1TypeService } from './v1-type.service.js';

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
 *   the options merged with `opts = slices.Concat(r.Options, opts)`; each path argument refused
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
 * - O documents each method with its operation's description (O:agency.go:37@f279718); the SDK
 *   model carries none, so no method doc is written.
 */
export class GoServiceRenderer {
  /**
   * @param goNamingService - names the service, its constructor, methods, params and arguments.
   * @param responseTypeService - writes a method's result type on v2.
   * @param v1TypeService - writes a method's result type on v1.
   * @param goSourceService - wraps the doc comments as gofmt leaves them.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly responseTypeService: ResponseTypeService,
    private readonly v1TypeService: V1TypeService,
    private readonly goSourceService: GoSourceService,
  ) {}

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
      ...listWrittenMethods(resource.methods).map((method) =>
        this.renderMethod(resource, method, context),
      ),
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
      ...(hasPathArguments ? ['errors', 'fmt'] : []),
      ...(hasHeaderFields ? ['fmt'] : []),
      `${modulePath}/option`,
    ];
  }

  /** The service struct and its constructor, by pointer on v1 (O:agency.go:31-35@f279718). */
  private renderServiceType(resource: IResourceModel, context: IGoSdkContext): string {
    const { namingContext } = context;
    const serviceName = this.goNamingService.toServiceName(resource.name, namingContext);
    const constructorName = this.goNamingService.toServiceConstructorName(
      resource.name,
      namingContext,
    );
    const isPointer = namingContext.surface === GoSurface.v1;
    return [
      ...this.goSourceService.wrapComment(
        `${serviceName} contains methods and other services that help with interacting with the ${context.packageName} API.\n\nNote, unlike clients, this service does not read variables from the environment automatically. You should not instantiate this service directly, and instead use the [${constructorName}] method instead.`,
        '',
      ),
      `type ${serviceName} struct {`,
      `\t${goOptionsMemberName} []option.RequestOption`,
      '}',
      '',
      ...this.goSourceService.wrapComment(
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

  /** One method (H:image.go:42-80@8dd4897; O:agency.go:38-47@f279718). */
  private renderMethod(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoSdkContext,
  ): string {
    const { namingContext } = context;
    const serviceName = this.goNamingService.toServiceName(resource.name, namingContext);
    const pathArguments = listPathArguments(method);
    const argumentNames = pathArguments.map(({ name }) =>
      this.goNamingService.toLocalName(name, namingContext),
    );
    const paramsArgument = this.toParamsArgument(method, namingContext.surface);
    const paramsTypeName = this.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      namingContext,
    );
    const parameters = [
      'ctx context.Context',
      ...argumentNames.map((name) => `${name} string`),
      ...(paramsArgument === null ? [] : [`${paramsArgument} ${paramsTypeName}`]),
      'opts ...option.RequestOption',
    ];
    const result = this.toMethodResult(method, context);
    const methodName = this.goNamingService.toMethodName(method.name, namingContext);
    return [
      `func (r *${serviceName}) ${methodName}(${parameters.join(', ')}) ${result.signature} {`,
      ...this.renderHeaderLoops(method, paramsArgument, context),
      `\topts = slices.Concat(r.${goOptionsMemberName}, opts)`,
      ...result.preludeLines,
      ...pathArguments.flatMap((parameter, index) => [
        `\tif ${argumentNames[index] ?? ''} == "" {`,
        `\t\terr = errors.New("missing required ${parameter.wireName} parameter")`,
        `\t\t${result.errorReturn}`,
        '\t}',
      ]),
      `\tpath := ${this.toPathExpression(method.path, argumentNames)}`,
      `\terr = requestconfig.ExecuteNewRequest(ctx, ${requireHttpMethodConstant(method)}, path, ${this.toSentArgument(method, paramsArgument)}, ${result.destination}, opts...)`,
      result.finalReturn,
      '}',
    ].join('\n');
  }

  /**
   * A method's params argument name, or `null` when it has none: on v1 `body` for JSON body fields;
   * on v2 `body` or `query` by its params fields (task 449).
   */
  private toParamsArgument(method: IMethodModel, surface: GoSurface): string | null {
    if (surface === GoSurface.v1) {
      return listBodyFields(method).length > 0 ? 'body' : null;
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
      `\tfor _, v := range ${paramsArgument}.${this.responseTypeService.toFieldName(name, context)} {`,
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
    const resultType =
      context.namingContext.surface === GoSurface.v1
        ? this.v1TypeService.toMethodResultType(method, context)
        : this.responseTypeService.toMethodResultType(method, context);
    if (resultType === undefined) {
      throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its response');
    }
    if (resultType === null) {
      return {
        signature: '(err error)',
        errorReturn: 'return err',
        destination: 'nil',
        finalReturn: '\treturn err',
        preludeLines: [
          '\topts = append([]option.RequestOption{option.WithHeader("Accept", "*/*")}, opts...)',
        ],
      };
    }
    return {
      signature: `(res *${resultType}, err error)`,
      errorReturn: 'return nil, err',
      destination: '&res',
      finalReturn: '\treturn res, err',
      preludeLines: [],
    };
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
