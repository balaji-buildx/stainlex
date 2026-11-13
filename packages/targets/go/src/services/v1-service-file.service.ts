import type { IMethodModel, IResourceModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  listBodyFields,
  listPathArguments,
  listWrittenMethods,
  requireHttpMethodConstant,
} from '../constants/go-written-scope.constant.js';
import type { IGoMethodResult } from '../interfaces/i-go-method-result.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { GoNamingService } from './go-naming.service.js';
import type { GoSourceService } from './go-source.service.js';
import type { V1TypeService } from './v1-type.service.js';

/** A path template's parameter, `{name}`, which `fmt.Sprintf` fills with `%s`. */
const pathParameterPattern = /\{[^}]+\}/g;

/**
 * Writes the head of a v1 resource file: its service, a pointer `*<Prefix>Service` built by
 * `New<Prefix>Service`, then its methods, in the shape of O's vintage (OneBusAway `f279718`), which
 * L (lithic-go `008aeaf`) shares.
 *
 * @remarks
 * - **Service** (O:agency.go:18-35@f279718; L:card.go:28-48@008aeaf, less its sub-services): the doc paragraph, `type …
 *   struct { Options []option.RequestOption }`, and a constructor that returns `(r *…Service)`,
 *   sets `r = &…Service{}` and `r.Options = opts`.
 * - **Method** (O:agency.go:38-47@f279718; L:card.go:64-73@008aeaf): the options merged with
 *   `opts = slices.Concat(r.Options, opts)`; each path argument refused when empty, naming its wire
 *   name; the path relative to the base URL through `fmt.Sprintf` with no escaping; then
 *   `requestconfig.ExecuteNewRequest` and `return res, err`. A method with no response prepends an
 *   `Accept` header of any type and returns only `err` (L:authrulev2.go:106-116@008aeaf). K's older vintage merges
 *   with `append(r.Options[:], opts...)` and returns bare (K:audience.go:38-47@4b86a0d), a vintage
 *   difference, not written.
 * - A method with body fields takes `body <Prefix><Method>Params` (L:card.go:80@008aeaf).
 * - O documents each method with its operation's description (O:agency.go:37@f279718); the SDK
 *   model carries none, so no method doc is written.
 */
export class V1ServiceFileService {
  /**
   * @param goNamingService - names the service, its constructor, methods, params and arguments.
   * @param v1TypeService - writes each method's result type.
   * @param goSourceService - wraps the doc comments as gofmt leaves them.
   */
  constructor(
    private readonly goNamingService: GoNamingService,
    private readonly v1TypeService: V1TypeService,
    private readonly goSourceService: GoSourceService,
  ) {}

  /**
   * Writes a resource's service and its methods.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK.
   * @returns the declarations, in method order, without a trailing newline.
   * @throws UnwritableSdkModelException when a method's verb or response is one v1 does not write
   *   (a missed shape).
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
   * names `option`; a method also uses `context`, `net/http`, `slices` and `requestconfig`, and a
   * path argument `errors` and `fmt`.
   *
   * @param resource - a written top-level resource.
   * @param context - the SDK.
   * @returns the import paths, unsorted.
   */
  listImports(resource: IResourceModel, context: IGoSdkContext): string[] {
    const methods = listWrittenMethods(resource.methods);
    const hasPathArguments = methods.some((method) => listPathArguments(method).length > 0);
    const { modulePath } = context;
    return [
      ...(methods.length > 0
        ? ['context', 'net/http', 'slices', `${modulePath}/internal/requestconfig`]
        : []),
      ...(hasPathArguments ? ['errors', 'fmt'] : []),
      `${modulePath}/option`,
    ];
  }

  /** The service struct and its constructor (O:agency.go:18-35@f279718). */
  private renderServiceType(resource: IResourceModel, context: IGoSdkContext): string {
    const { namingContext } = context;
    const serviceName = this.goNamingService.toServiceName(resource.name, namingContext);
    const constructorName = this.goNamingService.toServiceConstructorName(
      resource.name,
      namingContext,
    );
    return [
      ...this.goSourceService.wrapComment(
        `${serviceName} contains methods and other services that help with interacting with the ${context.packageName} API.\n\nNote, unlike clients, this service does not read variables from the environment automatically. You should not instantiate this service directly, and instead use the [${constructorName}] method instead.`,
        '',
      ),
      `type ${serviceName} struct {`,
      '\tOptions []option.RequestOption',
      '}',
      '',
      ...this.goSourceService.wrapComment(
        `${constructorName} generates a new service that applies the given options to each request. These options are applied after the parent client's options (if there is one), and before any request-specific options.`,
        '',
      ),
      `func ${constructorName}(opts ...option.RequestOption) (r *${serviceName}) {`,
      `\tr = &${serviceName}{}`,
      '\tr.Options = opts',
      '\treturn',
      '}',
    ].join('\n');
  }

  /** One method (O:agency.go:38-47@f279718). */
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
    const hasBody = listBodyFields(method).length > 0;
    const paramsTypeName = this.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      namingContext,
    );
    const parameters = [
      'ctx context.Context',
      ...argumentNames.map((name) => `${name} string`),
      ...(hasBody ? [`body ${paramsTypeName}`] : []),
      'opts ...option.RequestOption',
    ];
    const result = this.toMethodResult(method, context);
    const methodName = this.goNamingService.toMethodName(method.name, namingContext);
    return [
      `func (r *${serviceName}) ${methodName}(${parameters.join(', ')}) ${result.signature} {`,
      '\topts = slices.Concat(r.Options, opts)',
      ...result.preludeLines,
      ...pathArguments.flatMap((parameter, index) => [
        `\tif ${argumentNames[index] ?? ''} == "" {`,
        `\t\terr = errors.New("missing required ${parameter.wireName} parameter")`,
        `\t\t${result.errorReturn}`,
        '\t}',
      ]),
      `\tpath := ${this.toPathExpression(method.path, argumentNames)}`,
      `\terr = requestconfig.ExecuteNewRequest(ctx, ${requireHttpMethodConstant(method)}, path, ${hasBody ? 'body' : 'nil'}, ${result.destination}, opts...)`,
      result.finalReturn,
      '}',
    ].join('\n');
  }

  /**
   * How a method reads its result: a decoded response (L:card.go:64-73@008aeaf), or only an error
   * with an `Accept` header of any type (L:authrulev2.go:106-116@008aeaf).
   *
   * @throws UnwritableSdkModelException when v1 cannot write the response (a missed shape).
   */
  private toMethodResult(method: IMethodModel, context: IGoSdkContext): IGoMethodResult {
    const resultType = this.v1TypeService.toMethodResultType(method, context);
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
   * argument in path order, with no escaping (O:agency.go:44@f279718).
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
