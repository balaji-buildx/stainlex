import {
  type IMethodModel,
  type IParameterModel,
  type ISdkModel,
  isParameterRequiredInSignature,
  isParamsField,
  isPositionalArgument,
  mockServerBaseUrl,
  ParameterLocation,
  testBaseUrlVariable,
} from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type ITargetInspection,
  type ITargetWarning,
  type IUnwritableShape,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import {
  findWrittenDiscriminator,
  isStreamRead,
  resolveSplitParamsBase,
} from '../constants/streaming-method.constant.js';
import { testValueOmittedCode } from '../constants/test-value-omitted-code.constant.js';
import { isFileSent } from '../constants/upload-writing.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IEndpointTestScope } from '../interfaces/i-endpoint-test-scope.js';
import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { ITestValueOutcome } from '../interfaces/i-test-value-outcome.js';
import type { TestValueService } from './test-value.service.js';
import type { TestValueFindingService } from './test-value-finding.service.js';
import type { TypePositionService } from './type-position.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/** The two tests every method gets, in order: the second sends every parameter, the first does not. */
const testVariants = [
  { title: 'only required params', includesOptional: false },
  { title: 'required and optional params', includesOptional: true },
];

/**
 * Builds an endpoint test file (`tests/api-resources/<resource path>.test.ts`, or `top-level.test.ts`
 * for the client's own methods): for every method, one test that calls it with only its required
 * parameters and one that calls it with all of them, against the mock server (F35).
 *
 * @remarks
 * The SDK model carries types, not the spec's examples, so `TestValueService` derives every value
 * from the type alone.
 *
 * The client is imported by the package's name, from the SDK model's `targetPackages`, as a user
 * imports it (G47-I3); the SDK's tsconfig and Jest config map that name to `src/index`.
 */
export class EndpointTestFileService {
  /**
   * @param typeScriptNamingService - cases the method, option and argument names.
   * @param testValueFindingService - finds why no test of an operation can pass against a mock.
   * @param testValueService - derives the value each parameter and client option is given.
   * @param typePositionService - builds the request scope the values are derived in.
   */
  constructor(
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly testValueFindingService: TestValueFindingService,
    private readonly testValueService: TestValueService,
    private readonly typePositionService: TypePositionService,
  ) {}

  /**
   * Builds one endpoint test file. It imports the client class, and `toFile` beside it when a
   * tested method sends a file, which its tests upload through `toFile` (F15).
   *
   * @param scope - the file's path, the methods it tests and what they are called on.
   * @param model - the SDK model, for the client's options and the models the parameters name.
   * @returns the file, unformatted and without the generated-file header.
   * @throws UnwritableSdkModelException when the SDK model names no TypeScript package, which the
   *   unwritable-shape finder lists first.
   */
  buildTestFile(scope: IEndpointTestScope, model: ISdkModel): IOutputFile {
    const { className } = model.client;
    const baseContext: ITestValueContext = {
      includesOptional: false,
      model,
      typeScope: this.typePositionService.buildScope(TypePosition.request, model.models),
      isCoerced: false,
      modelsInProgress: [],
      findings: null,
    };
    const tests = scope.methods.flatMap((method) =>
      testVariants.map((variant) => this.buildTest(scope.receiver, method, variant, baseContext)),
    );
    const packageName = model.targetPackages.find(
      ({ target }) => target === typescriptTarget,
    )?.packageName;
    if (packageName === undefined) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        scope.path,
        'no package name to import',
      );
    }
    return {
      path: scope.path,
      content: [
        isFileSent(scope.methods)
          ? `import ${className}, { toFile } from '${packageName}';`
          : `import ${className} from '${packageName}';`,
        '',
        this.buildClientConstant(model),
        '',
        `describe('${scope.title}', () => {`,
        tests.join('\n\n'),
        '});',
        '',
      ].join('\n'),
    };
  }

  /**
   * Inspects a method's tests by running the render that writes them over both test variants, so
   * the refusal, the omission and the written value come from one traversal. Nothing is written.
   *
   * @param ownerPath - the dotted resource path the method is on, or `client`.
   * @param method - the method.
   * @param model - the SDK model.
   * @returns the shapes the render recorded, in parameter order, possibly repeated; and the
   *   `Test/ValueOmitted` Warnings (T11, D4), one per optional entry or parameter left out of the
   *   test with optional params and one per value that skips a test, possibly repeated across the
   *   two tests; `UnwritableShapeFinderService.inspect` keeps each once.
   */
  inspectTests(ownerPath: string, method: IMethodModel, model: ISdkModel): ITargetInspection {
    const shapes: IUnwritableShape[] = [];
    const warnings = this.buildFindingArguments(ownerPath, method, model, shapes).flatMap(
      ({ leftOut, blocking }) => [
        ...leftOut.map(({ wireName, cause }) =>
          this.toWarning(cause, `${wireName} is left out of the test with optional params`),
        ),
        ...blocking.map((cause) => this.toWarning(cause, 'the test is skipped')),
      ],
    );
    return { shapes, warnings };
  }

  /** Builds both test variants' arguments with findings collected into `shapes`. */
  private buildFindingArguments(
    ownerPath: string,
    method: IMethodModel,
    model: ISdkModel,
    shapes: IUnwritableShape[],
  ): Array<ITestValueOutcome<string[]>> {
    const typeScope = this.typePositionService.buildScope(TypePosition.request, model.models);
    return testVariants.map(({ includesOptional }) =>
      this.buildArguments(method, {
        includesOptional,
        model,
        typeScope,
        isCoerced: false,
        modelsInProgress: [],
        findings: {
          shapes,
          subject: `method ${ownerPath}.${method.name}`,
          specPointer: method.specPointer,
        },
      }),
    );
  }

  /** Describes a value with no valid derivation, and what was done about it, as a warning. */
  private toWarning(cause: ITestOmittedValue, consequence: string): ITargetWarning {
    const { name, reason, subject, specPointer } = cause;
    return {
      code: testValueOmittedCode,
      specPointer,
      description: `${subject ?? name}: ${consequence}, because ${name} is ${reason}`,
    };
  }

  /**
   * Writes the client every test shares: required options with placeholder values, pointed at the
   * mock server unless `TEST_API_BASE_URL` names another.
   */
  private buildClientConstant(model: ISdkModel): string {
    const options = model.client.options
      .filter((option) => option.isRequired)
      .map(
        (option) =>
          `${this.typeScriptNamingService.toCamelCase(option.name, model.casing)}: ${this.testValueService.renderOptionValue(option, model)},`,
      );
    return [
      `const client = new ${model.client.className}({`,
      ...options,
      `baseURL: process.env['${testBaseUrlVariable}'] ?? '${mockServerBaseUrl}',`,
      '});',
    ].join('\n');
  }

  /**
   * Writes one test: it calls the method and, when the method has a JSON response, checks that one
   * came back. A test that a value with no valid derivation blocks is written as skipped, with the
   * reason in a comment above it and no body (T11, D4; the form is UNCONFIRMED against Stainless's
   * `skip_test_reason` output).
   */
  private buildTest(
    receiver: string,
    method: IMethodModel,
    variant: (typeof testVariants)[number],
    baseContext: ITestValueContext,
  ): string {
    const methodName = this.typeScriptNamingService.toCamelCase(
      method.name,
      baseContext.model.casing,
    );
    const context: ITestValueContext = {
      ...baseContext,
      includesOptional: variant.includesOptional,
    };
    const title = `${methodName}: ${variant.title}`;
    const { result, blocking } = this.buildArguments(method, context);
    const call = `${receiver}.${methodName}(${result.join(', ')})`;
    const isAlwaysPresent =
      method.responseType !== null &&
      (method.responseEnvelopeProperty === null || method.isResponseEnvelopePropertyRequired);
    const body = isAlwaysPresent
      ? [`const response = await ${call};`, 'expect(response).toBeDefined();']
      : [`await ${call};`];
    const [cause] = blocking;
    if (cause === undefined) {
      return [`test('${title}', async () => {`, ...body, '});'].join('\n');
    }
    const isCallKept = blocking.length === 1 && isStreamRead(method);
    return [
      `// skipped: ${cause.name} is ${cause.reason}`,
      isCallKept
        ? [`test.skip('${title}', async () => {`, ...body, '});'].join('\n')
        : `test.skip('${title}', async () => {});`,
    ].join('\n');
  }

  /**
   * Builds the call's arguments: every positional parameter, then the params object when it has any
   * field to send. A params object with no required or soft-required field is left out of the first
   * test, as a caller would leave it out. Its body fields are the ones the body's object keywords
   * allow (`TestValueService.selectParamsFields`, T4). An optional params field whose value has no
   * valid derivation is left out; any other such value blocks the test (T11, D4). An operation no
   * test can pass against a mock blocks it alone, and no value is derived
   * (`TestValueFindingService.findOperationSkip`), except a stream's: its call is still written in
   * the skipped test, so the SDK's compile checks it.
   */
  private buildArguments(
    method: IMethodModel,
    context: ITestValueContext,
  ): ITestValueOutcome<string[]> {
    const skip = this.testValueFindingService.findOperationSkip(method, context);
    if (skip === null) {
      return this.buildCallArguments(method, context);
    }
    if (!isStreamRead(method)) {
      return { result: [], leftOut: [], blocking: [skip] };
    }
    const call = this.buildCallArguments(method, context);
    return { ...call, blocking: [skip, ...call.blocking] };
  }

  /**
   * Derives the call's arguments, as `buildArguments` describes. A dual-mode stream's first test
   * passes `{}` (`toArguments`), which its non-streaming overload takes, and its discriminator is
   * sent `false`, the non-streaming overload (UNCONFIRMED against Stainless's tests).
   */
  private buildCallArguments(
    method: IMethodModel,
    context: ITestValueContext,
  ): ITestValueOutcome<string[]> {
    const discriminator = findWrittenDiscriminator(method);
    const outcome: ITestValueOutcome<string[]> = { result: [], leftOut: [], blocking: [] };
    const positional = method.parameters
      .filter(isPositionalArgument)
      .flatMap((parameter) => this.renderParameter(parameter, false, context, outcome) ?? []);
    const paramsFields = method.parameters.filter(isParamsField);
    const bodySelection = this.testValueService.selectParamsFields(
      paramsFields.filter(({ location }) => location === ParameterLocation.body),
      method.paramsObjectConstraints,
      context,
    );
    const fields = paramsFields.flatMap((parameter) => {
      if (parameter.location === ParameterLocation.body) {
        return bodySelection.result.filter(({ wireName }) => wireName === parameter.wireName);
      }
      return context.includesOptional || isParameterRequiredInSignature(parameter)
        ? [parameter]
        : [];
    });
    const composed = this.testValueService.renderComposedEntries(
      method.paramsComposedModels,
      fields.map(({ name }) => name),
      context,
    );
    outcome.leftOut.push(...composed.leftOut);
    outcome.blocking.push(...bodySelection.blocking, ...composed.blocking);
    const fieldEntries = fields.flatMap((parameter) => {
      const isOmittable = !isParameterRequiredInSignature(parameter);
      const text =
        parameter === discriminator
          ? 'false'
          : this.renderParameter(parameter, isOmittable, context, outcome);
      const key = this.typeScriptNamingService.toPropertyKey(parameter.name);
      return text === null ? [] : [`${key}: ${text}`];
    });
    return {
      ...outcome,
      result: this.toArguments(method, positional, [...composed.result, ...fieldEntries]),
    };
  }

  /**
   * Joins a call's positional arguments and its params object's entries. With no entry, the params
   * object is left out, unless the method is a dual-mode stream, whose params argument is required
   * (F14), so it passes `{}`.
   *
   * @param method - the method under test.
   * @param positional - the positional arguments.
   * @param entries - the params object's entries.
   * @returns the arguments, in order.
   */
  private toArguments(
    method: IMethodModel,
    positional: readonly string[],
    entries: readonly string[],
  ): string[] {
    if (entries.length > 0) {
      return [...positional, `{ ${entries.join(', ')} }`];
    }
    return resolveSplitParamsBase(method) === null ? [...positional] : [...positional, '{}'];
  }

  /**
   * Writes a parameter's value, adding what was left out of it to `outcome`. When a value with no
   * valid derivation blocks it, an omittable parameter is itself left out, and any other blocks the
   * test.
   *
   * @returns the value as TypeScript, `{}` for a type with no finite value, or `null` when the
   *   parameter is left out or blocks the test.
   */
  private renderParameter(
    parameter: IParameterModel,
    isOmittable: boolean,
    context: ITestValueContext,
    outcome: ITestValueOutcome<string[]>,
  ): string | null {
    const { result, leftOut, blocking } = this.renderParameterValue(parameter, context);
    outcome.leftOut.push(...leftOut);
    const [cause] = blocking;
    if (cause === undefined) {
      return result ?? '{}';
    }
    if (isOmittable) {
      outcome.leftOut.push({ wireName: parameter.wireName, cause });
    } else {
      outcome.blocking.push(...blocking);
    }
    return null;
  }

  /**
   * Writes a parameter's value, named after the parameter's SDK name. Any parameter but a body field
   * reaches the mock as text, which it coerces before validating (`isCoerced`, D3 I2). A query
   * parameter's value that lists objects, which the runtime cannot encode, has no valid derivation
   * (`TestValueService.renderQueryValue`, T15).
   */
  private renderParameterValue(
    parameter: IParameterModel,
    context: ITestValueContext,
  ): ITestValueOutcome<string | null> {
    const { findings } = context;
    const coercedContext: ITestValueContext = {
      ...context,
      isCoerced: parameter.location !== ParameterLocation.body,
    };
    const parameterContext: ITestValueContext =
      findings === null
        ? coercedContext
        : {
            ...coercedContext,
            findings: {
              ...findings,
              subject: `parameter ${parameter.wireName} of ${findings.subject}`,
              specPointer: parameter.specPointer,
            },
          };
    return parameter.location === ParameterLocation.query
      ? this.testValueService.renderQueryValue(parameter.type, parameter.name, parameterContext)
      : this.testValueService.renderPrunedValue(parameter.type, parameter.name, parameterContext);
  }
}
