import { type IReadmeExampleModel, type IParameterModel, retryDefaults } from '@stainlex/sdk-model';
import {
  DiagnosticSeverity,
  type IOutputFile,
  type ITargetWarning,
  type TestValue,
  TestValueKind,
  testValueOmittedCode,
} from '@stainlex/writer-kit';

import { renderClientTestDeclarations } from '../constants/go-client-test.constant.js';
import { isStreamOnly } from '../constants/go-streaming.constant.js';
import {
  listMockTestImports,
  listSkipLines,
  renderMockClientLines,
  testNotWrittenCode,
} from '../constants/go-test-text.constant.js';
import {
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoExampleTestParts } from '../interfaces/i-go-example-test-parts.js';
import type { IGoExampleTestSlot } from '../interfaces/i-go-example-test-slot.js';
import type { IGoExampleTestTarget } from '../interfaces/i-go-example-test-target.js';
import type { IGoSdkContext } from '../interfaces/i-go-sdk-context.js';
import type { IGoTestCall } from '../interfaces/i-go-test-call.js';
import type { IGoTestValueSource } from '../interfaces/i-go-test-value-source.js';

/** The README example slot `client_test.go` calls, and the file. */
const clientTestSlot: IGoExampleTestSlot = {
  slot: 'default',
  path: 'client_test.go',
  subject: 'its tests call',
};

/** The README example slot `usage_test.go` calls, and the file. */
const usageTestSlot: IGoExampleTestSlot = {
  slot: 'headline',
  path: 'usage_test.go',
  subject: 'its test calls',
};

/** The variable a usage test assigns its result to when the example names none (K, H). */
const defaultResultName = 'response';

/**
 * Writes the two tests that call a README example (F35, F23, M5b task 466; go-output-observed-v1,
 * "Tests"): `client_test.go`, written fresh, whose user-agent, retry and context tests call the
 * `readme.example_requests.default` example's method through a closure transport, and `usage_test.go`,
 * whose `TestUsage` calls the `headline` example against the mock.
 *
 * @remarks
 * - The slots are read from the pins: K's client tests call `Users.Get(…, "dnedry")`, its `default`
 *   example, and its usage test `Workflows.Trigger`, its `headline` one; O and H agree, each slot
 *   naming one method (test/fixtures/config/real/knocklabs-docs-7f0146cf/stainless.yml:436-454,
 *   OneBusAway-sdk-config:237-250, kernel-hypeman-ebac6953:232-241). Stainless requires both slots; a
 *   config without one, or whose example names a method these tests cannot call, gets no file and the
 *   Note `Test/NotWritten`.
 * - The usage test assigns the result to `assign_to`, else `response` (K, H), and logs
 *   `response_property`, else the whole result (O). O's `currentTime` and H's logged `Status`, which
 *   their configs do not set, follow no rule a pin states (UNCONFIRMED).
 * - On v1 a failed usage call is `t.Error` then `return` (O:usage_test.go:28-31@f279718, K); on v2
 *   `t.Fatalf` (H:usage_test.go:29-31@8dd4897, A), a vintage difference read as the surface's.
 * - An example value the test cannot write is the Warning `Test/ValueOmitted`, as an endpoint test's.
 */
export class GoExampleTestService {
  /**
   * @param parts - the call, layout, naming and field-name services.
   */
  constructor(private readonly parts: IGoExampleTestParts) {}

  /**
   * Writes `client_test.go` and `usage_test.go`, each when its example names a method they can call.
   *
   * @param context - the SDK.
   * @returns the files.
   */
  listFiles(context: IGoSdkContext): IOutputFile[] {
    const clientTarget = this.findTarget(clientTestSlot.slot, context);
    const usageTarget = this.findTarget(usageTestSlot.slot, context);
    return [
      ...(clientTarget === null ? [] : [this.buildClientTestFile(clientTarget, context)]),
      ...(usageTarget === null ? [] : [this.buildUsageTestFile(usageTarget, context)]),
    ];
  }

  /**
   * Lists the Note `Test/NotWritten` for each file not written, and the usage test's
   * `Test/ValueOmitted` Warnings.
   *
   * @param context - the SDK.
   * @returns the findings.
   */
  listFindings(context: IGoSdkContext): ITargetWarning[] {
    const notes = [clientTestSlot, usageTestSlot].flatMap(({ slot, path, subject }) => {
      if (this.findTarget(slot, context) !== null) {
        return [];
      }
      const isSet = context.model.readmeExamples.some(({ name }) => name === slot);
      const cause = isSet
        ? 'whose method the Go tests do not call'
        : 'which the config does not set';
      return [
        {
          code: testNotWrittenCode,
          severity: DiagnosticSeverity.note,
          specPointer: null,
          description: `${path} is not written: ${subject} the readme.example_requests.${slot} example, ${cause}`,
        },
      ];
    });
    const usageTarget = this.findTarget(usageTestSlot.slot, context);
    if (usageTarget === null) {
      return notes;
    }
    const call = this.buildCall(usageTarget, context);
    const subject = usageTestSlot.path;
    return [
      ...notes,
      ...call.leftOut.map(({ wireName, reason }) => ({
        code: testValueOmittedCode,
        specPointer: usageTarget.method.specPointer,
        description: `${subject}: ${wireName} is left out of the test: ${reason}`,
      })),
      ...call.blocking.slice(0, 1).map(({ wireName, reason }) => ({
        code: testValueOmittedCode,
        specPointer: usageTarget.method.specPointer,
        description: `${subject}: the test is generated as skipped: ${wireName} is ${reason}`,
      })),
    ];
  }

  /**
   * The example in a slot and the written method it names, or `null` when the config sets none or the
   * method is the client's own or only streams.
   */
  private findTarget(slot: string, context: IGoSdkContext): IGoExampleTestTarget | null {
    const example = context.model.readmeExamples.find(({ name }) => name === slot);
    if (example === undefined) {
      return null;
    }
    const resource = listWrittenResources(context.model.resources).find(
      ({ resourcePath }) => resourcePath.join('.') === example.resourcePath.join('.'),
    );
    const method = listWrittenMethods(resource?.methods ?? []).find(
      ({ name }) => name === example.methodName,
    );
    if (resource === undefined || method === undefined || isStreamOnly(method)) {
      return null;
    }
    return { example, resource, method };
  }

  /** The example's call: each param it lists, as the method's arguments take it. */
  private buildCall(target: IGoExampleTestTarget, context: IGoSdkContext): IGoTestCall {
    return this.parts.goTestCallService.buildCall(
      target.resource,
      target.method,
      context,
      this.toExampleSource(target.example),
    );
  }

  /** The values a README example lists, each a JSON scalar, by wire name. */
  private toExampleSource(example: IReadmeExampleModel): IGoTestValueSource {
    return {
      includesOptional: true,
      isSet: ({ wireName }: IParameterModel): boolean => Object.hasOwn(example.params, wireName),
      resolveValue: ({ wireName }: IParameterModel): TestValue | null => {
        const value = example.params[wireName];
        return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
          ? { kind: TestValueKind.scalar, value }
          : null;
      },
    };
  }

  /** `client_test.go`: the closure transport and the client tests, each calling the example. */
  private buildClientTestFile(target: IGoExampleTestTarget, context: IGoSdkContext): IOutputFile {
    const { goTestCallService } = this.parts;
    const call = this.buildCall(target, context);
    const maxRetries = target.method.requestDefaults?.maxRetries ?? retryDefaults.maxRetries;
    const declarations = renderClientTestDeclarations({
      clientConstructor: goTestCallService.toClientConstructor(context),
      clientName: context.model.client.className,
      optionArguments: goTestCallService.listOptionArguments(context),
      discardPrefix: call.hasResult ? '_, _ = ' : '_ = ',
      errorPrefix: call.hasResult ? '_, err := ' : 'err := ',
      attemptCount: maxRetries + 1,
      renderCall: (prefix, contextExpression, indent) =>
        goTestCallService.renderCallLines(call, prefix, contextExpression, indent),
    });
    const { modulePath } = context;
    return {
      path: clientTestSlot.path,
      content: `${context.header}${this.parts.goSourceRenderer.renderFile({
        packageName: `${context.packageName}_test`,
        imports: [
          ...['context', 'fmt', 'net/http', 'reflect', 'testing', 'time'],
          ...[modulePath, `${modulePath}/internal`, `${modulePath}/option`],
          ...call.imports,
        ],
        declarations,
      })}`,
    };
  }

  /** `usage_test.go`: `TestUsage`, calling the example against the mock and logging its result. */
  private buildUsageTestFile(target: IGoExampleTestTarget, context: IGoSdkContext): IOutputFile {
    const { goTestCallService } = this.parts;
    const call = this.buildCall(target, context);
    const resultName = this.parts.goNamingService.toLocalName(
      target.example.assignTo ?? defaultResultName,
      context.namingContext,
    );
    const lines = [
      'func TestUsage(t *testing.T) {',
      ...listSkipLines(context.model.testSettings.isMockTestDisabled, call.blocking),
      ...renderMockClientLines(
        goTestCallService.toClientConstructor(context),
        goTestCallService.listOptionArguments(context),
      ),
      ...goTestCallService.renderCallLines(
        call,
        call.hasResult ? `${resultName}, err := ` : 'err := ',
        'context.TODO()',
        '\t',
      ),
      ...this.renderUsageEnd(target, call.hasResult ? resultName : null, context),
      '}',
    ];
    return {
      path: usageTestSlot.path,
      content: `${context.header}${this.parts.goSourceRenderer.renderFile({
        packageName: `${context.packageName}_test`,
        imports: [...listMockTestImports(context.modulePath), ...call.imports],
        declarations: [lines.join('\n')],
      })}`,
    };
  }

  /** The usage test's end: the error checked as the surface's template does, then the result logged. */
  private renderUsageEnd(
    target: IGoExampleTestTarget,
    resultName: string | null,
    context: IGoSdkContext,
  ): string[] {
    const isV1 = context.namingContext.surface === GoSurface.v1;
    const errorLines = isV1
      ? ['\tif err != nil {', '\t\tt.Error(err)', '\t\treturn', '\t}']
      : ['\tif err != nil {', '\t\tt.Fatalf("err should be nil: %s", err.Error())', '\t}'];
    if (resultName === null) {
      return errorLines;
    }
    const { responseProperty } = target.example;
    if (responseProperty === null) {
      return [...errorLines, `\tt.Logf("%+v\\n", ${resultName})`];
    }
    const fieldName = isV1
      ? this.parts.v1TypeService.toFieldName(responseProperty, context)
      : this.parts.responseTypeService.toFieldName(responseProperty, context);
    return [...errorLines, `\tt.Logf("%+v\\n", ${resultName}.${fieldName})`];
  }
}
