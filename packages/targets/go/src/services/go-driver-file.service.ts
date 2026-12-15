import type { ISdkModel } from '@stainlex/sdk-model';

import { resolveGoClientName } from '../constants/go-target.constant.js';
import { isWrittenEnvironment } from '../constants/go-written-scope.constant.js';
import { toGoStringLiteral } from '../constants/go-string-literal.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoDriverFileParts } from '../interfaces/i-go-driver-file-parts.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';
import type { GoDriverCallService } from './go-driver-call.service.js';

/** The neutral client option that picks one of the client's environments by its config name. */
const environmentOptionName = 'environment';

/** The neutral request option that carries the caller's idempotency key. */
const idempotencyKeyOptionName = 'idempotency_key';

/**
 * Writes the driver's `calls.go` for one SDK on its surface (M5 task 461): the client constructor,
 * the client options and the call cases, everything of the driver that differs between SDKs and
 * surfaces; `main.go` and `support.go` are the same for all.
 *
 * @remarks
 * - `newClient` returns the client `main.go` calls through: v1's `NewClient` returns a pointer,
 *   which is passed as it is; v2's returns the value, whose address is passed.
 * - A client option the model declares maps to its `With<Option>` function, and `environment` to
 *   the chosen environment's `WithEnvironment<Name>` function, when the client has written
 *   environments and declares no option of that name. Any other name falls to `support.go`'s built-in
 *   options, which refuse a name with no Go mapping.
 * - The request option `idempotency_key` maps to `option.WithHeader(<idempotency header>, key)` when
 *   the client declares an idempotency header; every other request option is built in.
 * - Every line is gofmt-canonical and LF only, so the file is the same bytes on every platform (P3).
 */
export class GoDriverFileService {
  /**
   * @param parts - the writer's naming, result-type and surface services.
   * @param goDriverCallService - writes the call cases.
   */
  constructor(
    private readonly parts: IGoDriverFileParts,
    private readonly goDriverCallService: GoDriverCallService,
  ) {}

  /**
   * Writes `calls.go`.
   *
   * @param model - the SDK model of the fixture's SDK, read as the model the SDK is written from
   *   (`GoWriter.toWrittenModel`), so each call names the method and the shape the SDK writes.
   * @param modulePath - the SDK's module path, which the driver imports as `sdk`.
   * @returns the file's content.
   */
  buildCallsFile(model: ISdkModel, modulePath: string): string {
    const writtenModel = this.parts.goWriter.toWrittenModel(model);
    const context: IGoTypeContext = {
      model: writtenModel,
      namingContext: this.parts.surfaceSelectionService.resolveNamingContext(writtenModel),
    };
    const callCases = this.goDriverCallService.buildCallCases(context);
    const environmentCase = this.buildEnvironmentCase(context);
    const standardImports = [
      ...(callCases.length > 0 ? ['context'] : []),
      'encoding/json',
      ...(environmentCase.length > 0 ? ['errors'] : []),
    ];
    return [
      '// The calls of the stainlex conformance driver for one generated Go SDK (M5 task 461): its',
      '// client, its client options and one case per method, written for the SDK and its surface.',
      '',
      'package main',
      '',
      'import (',
      ...standardImports.map((path) => `\t"${path}"`),
      '',
      `\tsdk "${modulePath}"`,
      `\t"${modulePath}/option"`,
      ')',
      '',
      ...this.buildClientConstructor(context),
      '',
      '// clientOption maps one neutral client option the SDK declares to its option function; any',
      '// other is a built-in option.',
      'func clientOption(name string, value json.RawMessage) ([]option.RequestOption, error) {',
      '\tswitch name {',
      ...this.buildOptionCases(context),
      ...environmentCase,
      '\tdefault:',
      '\t\treturn builtInClientOption(name, value)',
      '\t}',
      '}',
      '',
      ...this.buildRequestOptionFunction(context),
      '',
      "// prepareCall reads a call's arguments for the method its neutral target names, and returns",
      '// the prepared call; it returns nil when the SDK has no such method.',
      'func prepareCall(client *sdkClient, call driverCall) (*preparedCall, error) {',
      '\tswitch call.Target {',
      ...callCases,
      '\tdefault:',
      '\t\treturn nil, nil',
      '\t}',
      '}',
      '',
    ].join('\n');
  }

  /**
   * `requestOption`: the request options the SDK maps itself, then the built-in ones. The neutral
   * `idempotency_key` is the caller's key, sent as the idempotency header the model declares, which
   * the SDK's private key generator keeps; an SDK with no idempotency header does not map it, so the
   * built-in options fault it.
   */
  private buildRequestOptionFunction(context: IGoTypeContext): string[] {
    const header = context.model.client.idempotencyHeader;
    return [
      '// requestOption maps one neutral request option the SDK declares to its option function; any',
      '// other is a built-in option.',
      'func requestOption(name string, value json.RawMessage) ([]option.RequestOption, error) {',
      ...(header === null
        ? []
        : [
            '\tswitch name {',
            `\tcase "${idempotencyKeyOptionName}":`,
            '\t\ttext, err := decodeOption[string](name, value)',
            `\t\treturn []option.RequestOption{option.WithHeader(${toGoStringLiteral(header)}, text)}, err`,
            '\t}',
          ]),
      '\treturn builtInRequestOption(name, value)',
      '}',
    ];
  }

  /**
   * `sdkClient`, the SDK's client struct under the one name `main.go` uses whatever
   * `options.client_name` calls it (task 460), and `newClient`: v1's pointer as it is, v2's value
   * by address.
   */
  private buildClientConstructor(context: IGoTypeContext): string[] {
    const clientName = resolveGoClientName(context.model.goTarget);
    return [
      "// sdkClient is the SDK's client struct.",
      `type sdkClient = sdk.${clientName}`,
      '',
      "// newClient builds the SDK's client.",
      'func newClient(opts ...option.RequestOption) *sdkClient {',
      ...(context.namingContext.surface === GoSurface.v1
        ? [`\treturn sdk.New${clientName}(opts...)`]
        : [`\tclient := sdk.New${clientName}(opts...)`, '\treturn &client']),
      '}',
    ];
  }

  /** One case per declared client option, its string value passed to its `With<Option>` function. */
  private buildOptionCases(context: IGoTypeContext): string[] {
    const { namingContext } = context;
    return context.model.client.options.flatMap((option) => [
      `\tcase ${toGoStringLiteral(option.name)}:`,
      '\t\ttext, err := decodeOption[string](name, value)',
      `\t\treturn []option.RequestOption{option.${this.parts.goNamingService.toOptionFunctionName(option, namingContext)}(text)}, err`,
    ]);
  }

  /**
   * The `environment` case: each written environment, by its config name, to its
   * `WithEnvironment<Name>` function; none when the client has no written environment or declares
   * an option of that name.
   */
  private buildEnvironmentCase(context: IGoTypeContext): string[] {
    const { client } = context.model;
    const environments = client.environments.filter(isWrittenEnvironment);
    const isDeclared = client.options.some(({ name }) => name === environmentOptionName);
    if (environments.length === 0 || isDeclared) {
      return [];
    }
    return [
      `\tcase "${environmentOptionName}":`,
      '\t\ttext, err := decodeOption[string](name, value)',
      '\t\tif err != nil {',
      '\t\t\treturn nil, err',
      '\t\t}',
      '\t\tswitch text {',
      ...environments.flatMap((environment) => [
        `\t\tcase ${toGoStringLiteral(environment.name)}:`,
        `\t\t\treturn []option.RequestOption{option.${this.parts.goNamingService.toEnvironmentFunctionName(environment, context.namingContext)}()}, nil`,
      ]),
      '\t\tdefault:',
      '\t\t\treturn nil, errors.New("unknown environment " + text)',
      '\t\t}',
    ];
  }
}
