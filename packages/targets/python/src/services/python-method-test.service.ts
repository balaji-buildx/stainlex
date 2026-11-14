import { type IMethodModel, ResponseKind } from '@stainlex/sdk-model';
import {
  type ITargetWarning,
  type TestValueFindingService,
  testValueOmittedCode,
} from '@stainlex/writer-kit';

import type { IMethodTestContext } from '../interfaces/i-method-test-context.js';
import type { IMethodTestScope } from '../interfaces/i-method-test-scope.js';
import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IPythonTestCall } from '../interfaces/i-python-test-call.js';
import type { IResourceMethodParts } from '../interfaces/i-resource-method-parts.js';
import type { PythonTestArgumentsService } from './python-test-arguments.service.js';
import type { ResourceMethodPartsService } from './resource-method-parts.service.js';

/** The line a raw and a streamed response both assert (`O tests/api_resources/test_agency.py:34@b90fe1f`). */
const rawHeaderCheck = 'assert response.http_request.headers.get("X-Stainless-Lang") == "python"';

/**
 * The reason a test carries when `settings.disable_mock_tests` skips it: the TypeScript writer's text
 * (`EndpointTestSkipService`), UNCONFIRMED against I's `Prism tests are disabled`
 * (`I tests/api_resources/test_embeddings.py:20@12b6674`).
 */
const mockTestsDisabledReason = 'mock server tests are disabled';

/**
 * Writes one method's generated tests, in the shape of O and I (topic 12 of
 * `python-output-observed-v1-2.md`):
 * - `test_method_<m>`: the call with its required arguments, its result checked by
 *   `assert_matches_type(<T>, <result>, path=["response"])` (`O tests/api_resources/test_agency.py:20-25@b90fe1f`);
 * - `test_method_<m>_with_all_params`: every argument too, written only when that call differs
 *   (`I tests/api_resources/test_embeddings.py:30-39@12b6674`);
 * - `test_raw_response_<m>`: through `with_raw_response`, asserting `is_closed`, the
 *   `X-Stainless-Lang: python` header and a typed `parse()` (`O ...test_agency.py:27-36`);
 * - `test_streaming_response_<m>`: through `with_streaming_response` as a context manager, open
 *   inside and closed after (`O ...test_agency.py:38-49`);
 * - `test_path_params_<m>`, for a method with path parameters: one `pytest.raises` per path value
 *   emptied in turn, the keyword ones first (`A tests/api_resources/beta/skills/test_versions.py:117-128@40155da`).
 *
 * The async twin awaits each call and `parse()` (`O ...test_agency.py:64-100`). A paginated method's
 * result is its page class (`A tests/api_resources/test_models.py:70,157@40155da`). A no-content
 * result is checked as `assert_matches_type(None, ...)`, which `tests/utils.py` asserts as `is None`
 * (UNCONFIRMED: no admitted reference has a void-response resource test; OA, a lead only under
 * ON-66, writes `assert <name> is None` in `tests/api_resources/test_containers.py`). A skipped method's tests each carry
 * `@pytest.mark.skip(reason=...)` above `@parametrize` (`I tests/api_resources/test_embeddings.py:20-21@12b6674`):
 * its `skip_test_reason` for Python, else the `disable_mock_tests` reason.
 *
 * No tests are written for a method whose stream a param switches on, a binary or text response or
 * a raw body argument (`findOmission`), or whose call with its required params is blocked by a value
 * with no valid derivation or an operation no mock passes (`PythonTestArgumentsService`, T11, D4,
 * T16, T17). A blocked call with all params drops `_with_all_params` alone, and an optional holder
 * left out of a call drops only that holder. Each is reported as `Test/ValueOmitted`
 * (`listOmissionWarnings`).
 */
export class PythonMethodTestService {
  /**
   * @param resourceMethodPartsService - reads the method as its resource module writes it.
   * @param pythonTestArgumentsService - derives and writes each call's arguments.
   * @param testValueFindingService - words each omission as the Warning `Test/ValueOmitted`.
   */
  constructor(
    private readonly resourceMethodPartsService: ResourceMethodPartsService,
    private readonly pythonTestArgumentsService: PythonTestArgumentsService,
    private readonly testValueFindingService: TestValueFindingService,
  ) {}

  /**
   * Reports what of a method's tests is left out, as the Warning `Test/ValueOmitted` (F35, D4): all
   * of them, for a shape `findOmission` names or a blocked call with required params; the test with
   * all params, for a blocked call with all params; and each optional holder left out of a call.
   *
   * @param method - a written method.
   * @param context - the resource, the client and the method reader's context.
   * @returns the warnings, each once, at the spec node of the value or the method.
   */
  listOmissionWarnings(method: IMethodModel, context: IMethodTestContext): ITargetWarning[] {
    const shapeReason = this.findOmission(method, context);
    if (shapeReason !== null) {
      const subject = `method ${[...context.location.names, method.name].join('.')}`;
      const description = `${subject}: its Python tests are left out, because the operation is ${shapeReason}`;
      return [{ code: testValueOmittedCode, specPointer: method.specPointer, description }];
    }
    const { testValueFindingService } = this;
    const requiredCall = this.listCall(method, context, false);
    if (requiredCall.blocking.length > 0) {
      return requiredCall.blocking.map((cause) =>
        testValueFindingService.toOmissionWarning(cause, 'its Python tests are left out'),
      );
    }
    const allCall = this.listCall(method, context, true);
    const warnings = [
      ...allCall.blocking.map((cause) =>
        testValueFindingService.toOmissionWarning(
          cause,
          'its Python test with all params is left out',
        ),
      ),
      ...requiredCall.leftOut.map(({ wireName, cause }) =>
        testValueFindingService.toOmissionWarning(
          cause,
          `${wireName} is left out of the Python tests`,
        ),
      ),
      ...allCall.leftOut.map(({ wireName, cause }) =>
        testValueFindingService.toOmissionWarning(
          cause,
          `${wireName} is left out of the Python test with all params`,
        ),
      ),
    ];
    return warnings.filter(
      (warning, index) =>
        warnings.findIndex(({ description }) => description === warning.description) === index,
    );
  }

  /**
   * Says why no test is written for a method whatever its values, worded to follow `is`.
   *
   * @param method - a written method.
   * @param context - the resource, the client and the method reader's context.
   * @returns the reason, or `null` when its tests are written.
   */
  findOmission(method: IMethodModel, context: IMethodTestContext): string | null {
    const parts = this.readParts(method, context, false);
    if (parts.stream !== null) {
      return 'a stream a param switches on, whose observed tests are overloads not written yet';
    }
    if (parts.bodyResponse !== null && method.responseKind !== ResponseKind.none) {
      return 'a binary or text response, whose observed tests mock the transport with respx, not written yet';
    }
    return (parts.upload?.positionalArgument ?? null) === null
      ? null
      : 'a raw body argument, for which no observed test shape is pinned';
  }

  /**
   * Writes one method's tests for the sync or the async class.
   *
   * @param method - a written method.
   * @param context - the resource, the client and the method reader's context.
   * @param isAsync - whether the tests are the async class's.
   * @returns the tests, indented as class members, with the imports they need; `null` for a method
   *   `findOmission` leaves untested, or whose call with its required params is blocked.
   */
  renderMethodTests(
    method: IMethodModel,
    context: IMethodTestContext,
    isAsync: boolean,
  ): IPythonCodeBlock | null {
    const isBlocked = this.listCall(method, context, false).blocking.length > 0;
    if (this.findOmission(method, context) !== null || isBlocked) {
      return null;
    }
    const parts = this.readParts(method, context, isAsync);
    const scope: IMethodTestScope = {
      parts,
      context,
      isAsync,
      resultType: parts.page?.page ?? parts.response,
      skipReason:
        method.pythonSkipTestReason ??
        (context.isMockTestDisabled ? mockTestsDisabledReason : null),
    };
    return {
      lines: this.renderTests(scope, method),
      imports: scope.resultType.imports,
    };
  }

  /** Reads the method for the sync or the async class. */
  private readParts(
    method: IMethodModel,
    context: IMethodTestContext,
    isAsync: boolean,
  ): IResourceMethodParts {
    return this.resourceMethodPartsService.readMethodParts(method, {
      ...context.methodContext,
      isAsync,
    });
  }

  /** The call's arguments, from the parameters Python writes. */
  private listCall(
    method: IMethodModel,
    context: IMethodTestContext,
    isAllParams: boolean,
  ): IPythonTestCall {
    return this.pythonTestArgumentsService.listArguments(method, context, isAllParams);
  }

  /** The method's tests, in the observed order: plain, all params, raw, streamed, path params. */
  private renderTests(scope: IMethodTestScope, method: IMethodModel): string[] {
    const { pythonTestArgumentsService } = this;
    const requiredCall = this.listCall(method, scope.context, false);
    const required = pythonTestArgumentsService.renderArguments(requiredCall, null);
    const allCall = this.listCall(method, scope.context, true);
    const all = pythonTestArgumentsService.renderArguments(allCall, null);
    const hasAllParamsTest =
      allCall.blocking.length === 0 && all.join('\n') !== required.join('\n');
    return [
      ...this.renderTest(scope, 'test_method', this.renderPlainBody(scope, required)),
      ...(hasAllParamsTest
        ? this.renderTest(
            scope,
            'test_method',
            this.renderPlainBody(scope, all),
            '_with_all_params',
          )
        : []),
      ...this.renderTest(scope, 'test_raw_response', this.renderRawBody(scope, required)),
      ...this.renderTest(
        scope,
        'test_streaming_response',
        this.renderStreamedBody(scope, required),
      ),
      ...this.renderPathParamsTest(scope, requiredCall),
    ];
  }

  /** One test: its skip marker, if any, its decorator and signature, then its body. */
  private renderTest(
    scope: IMethodTestScope,
    prefix: string,
    body: readonly string[],
    suffix = '',
  ): string[] {
    const fixture = scope.isAsync ? 'async_client' : 'client';
    const clientClass = `${scope.isAsync ? 'Async' : ''}${scope.context.clientClassName}`;
    const testName = `${prefix}_${scope.parts.name}${suffix}`;
    const skip =
      scope.skipReason === null
        ? []
        : [
            `    @pytest.mark.skip(reason=${JSON.stringify(scope.skipReason.replace(/\s+/g, ' '))})`,
          ];
    return [
      ...skip,
      '    @parametrize',
      `    ${scope.isAsync ? 'async ' : ''}def ${testName}(self, ${fixture}: ${clientClass}) -> None:`,
      ...body,
      '',
    ];
  }

  /** The plain call, its result checked. */
  private renderPlainBody(scope: IMethodTestScope, argumentLines: readonly string[]): string[] {
    const awaitText = scope.isAsync ? 'await ' : '';
    return [
      `        ${scope.context.resultName} = ${awaitText}${this.renderCall(scope, '', argumentLines)}`,
      `        ${this.renderCheck(scope)}`,
    ];
  }

  /** The call through `with_raw_response`: closed, sent as Python, its `parse()` checked. */
  private renderRawBody(scope: IMethodTestScope, argumentLines: readonly string[]): string[] {
    const call = this.renderCall(scope, '.with_raw_response', argumentLines);
    const awaitText = scope.isAsync ? 'await ' : '';
    return [
      `        response = ${awaitText}${call}`,
      '',
      '        assert response.is_closed is True',
      `        ${rawHeaderCheck}`,
      `        ${scope.context.resultName} = ${awaitText}response.parse()`,
      `        ${this.renderCheck(scope)}`,
    ];
  }

  /** The call through `with_streaming_response`, open inside its `with`, closed after it. */
  private renderStreamedBody(scope: IMethodTestScope, argumentLines: readonly string[]): string[] {
    const call = this.renderCall(scope, '.with_streaming_response', argumentLines);
    const awaitText = scope.isAsync ? 'await ' : '';
    return [
      `        ${scope.isAsync ? 'async ' : ''}with ${call} as response:`,
      '            assert not response.is_closed',
      `            ${rawHeaderCheck}`,
      '',
      `            ${scope.context.resultName} = ${awaitText}response.parse()`,
      `            ${this.renderCheck(scope)}`,
      '',
      '        assert cast(Any, response.is_closed) is True',
    ];
  }

  /**
   * The call, on one line: each argument keeps its trailing comma, so ruff's magic trailing comma
   * writes one argument a line, as the observed tests do (`O tests/api_resources/test_agency.py:22-24@b90fe1f`).
   */
  private renderCall(
    scope: IMethodTestScope,
    wrapper: string,
    argumentLines: readonly string[],
  ): string {
    const client = scope.isAsync ? 'async_client' : 'client';
    const callee = [client, ...scope.context.location.propertyPath].join('.');
    return `${callee}${wrapper}.${scope.parts.name}(${argumentLines.join(' ')})`;
  }

  /** The result's check: its type matched (`O tests/api_resources/test_agency.py:25@b90fe1f`). */
  private renderCheck(scope: IMethodTestScope): string {
    const { resultType, context } = scope;
    return `assert_matches_type(${resultType.text}, ${context.resultName}, path=["response"])`;
  }

  /** `test_path_params_<m>`: each path value emptied in turn, through `with_raw_response`; none without. */
  private renderPathParamsTest(scope: IMethodTestScope, call: IPythonTestCall): string[] {
    const names = this.pythonTestArgumentsService.listEmptiedPathNames(call);
    if (names.length === 0) {
      return [];
    }
    const blocks = names.map((name, index) => {
      const argumentLines = this.pythonTestArgumentsService.renderArguments(call, name);
      const message = `Expected a non-empty value for \`${name}\` but received ''`;
      return [
        ...(index === 0 ? [] : ['']),
        `        with pytest.raises(ValueError, match=r"${message}"):`,
        `            ${scope.isAsync ? 'await ' : ''}${this.renderCall(scope, '.with_raw_response', argumentLines)}`,
      ];
    });
    return this.renderTest(scope, 'test_path_params', blocks.flat());
  }
}
