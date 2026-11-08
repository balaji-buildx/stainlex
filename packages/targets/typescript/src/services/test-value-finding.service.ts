import {
  declaresSuccessResponse,
  type IMethodModel,
  type IPropertyModel,
} from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { IScalarComposition } from '../interfaces/i-scalar-composition.js';
import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { TestValue } from '../interfaces/i-test-value.js';
import {
  describeEmptyRequiredForm,
  describeRenamedMultipartPart,
  describeUnservedResponse,
} from '../constants/mock-unserved-operation.constant.js';
import { isStreamRead } from '../constants/streaming-method.constant.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { UnwritableShapeKind, UnwritableSdkModelException } from '@stainlex/writer-kit';

/**
 * Records the values `TestValueService` cannot give as findings for the unwritable-shape finder,
 * which runs the same render the writer runs, and throws when a test is being written.
 *
 * @remarks
 * Stateless: every method reads only what it is given.
 */
export class TestValueFindingService {
  /**
   * Gives a composition no one value satisfies. A scalar composed with an object, array, union or
   * model part has no valid derivation (T11, D4; F35, task 124): it is a value that is left out of
   * the test with its nearest optional holder, or skips the test, with a `Test/ValueOmitted`
   * warning, as every other value with no valid derivation is. Any other refusal is still
   * recorded as an `unsatisfiableComposition` finding when the finder runs this render, and gives
   * `{}`, which no test uses. The caller has already resolved the composition
   * (`ComposedTypeService.resolveScalarComposition`), so its refusal is used as given rather than
   * resolved again. A test being written throws for a recorded one instead: the finder refuses the
   * shape first, so reaching it there is a bug. Both rules are stainlex's own, UNCONFIRMED against
   * Stainless.
   *
   * @param composition - the refused composition, as the resolution wrote it: why no value is proved,
   *   and whether that is a value with no valid derivation.
   * @param name - the property or parameter the value is for.
   * @param context - the render's findings, or none when a test is being written.
   * @returns a value with no valid derivation, or `{}`, an object with no entry.
   * @throws UnwritableSdkModelException when a recorded refusal has no finding being collected.
   */
  resolveScalarRefusal(
    composition: IScalarComposition,
    name: string,
    context: ITestValueContext,
  ): TestValue {
    const { refusal, hasNoDerivation } = composition;
    if (hasNoDerivation === true) {
      return this.toOmittedValue(
        name,
        `a composition no one value satisfies (${refusal})`,
        context,
      );
    }
    const reason = refusal ?? 'no value satisfies every part';
    const { findings } = context;
    if (findings === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        'a composition of scalars',
        `${reason}; the unwritable-shape finder refuses this before a test is written, so reaching it is a bug`,
      );
    }
    findings.shapes.push(
      toUnwritableShape(
        UnwritableShapeKind.unsatisfiableComposition,
        findings.specPointer,
        `${findings.subject}: ${reason}, so no test value satisfies every part`,
      ),
    );
    return { kind: TestValueKind.object, entries: [] };
  }

  /**
   * Keeps a property's value, or gives a property that has no finite value (a model that contains
   * itself, cut at its second appearance) a value with no valid derivation (rulings D4-a, D4-b): an
   * optional one is left out with a `Test/ValueOmitted` warning, never silently, and a required one
   * blocks its nearest optional holder or skips the test. A required nullable one is written as
   * `null`. A property whose render already recorded its own finding is left out (`null`).
   *
   * @param property - the property.
   * @param value - its value, or `null` when it has none.
   * @param shapeCount - how many findings were recorded before the value was rendered.
   * @param context - where the findings are collected, which names the subject; none on the writer
   *   pass.
   * @returns the value, `null` as a value, a value with no valid derivation, or `null` when the
   *   property is left out.
   */
  toPropertyValue(
    property: IPropertyModel,
    value: TestValue | null,
    shapeCount: number,
    context: ITestValueContext,
  ): TestValue | null {
    const isRecorded = (context.findings?.shapes.length ?? 0) > shapeCount;
    if (value !== null || isRecorded) {
      return value;
    }
    if (property.isRequired && property.type.isNullable) {
      return { kind: TestValueKind.scalar, value: null };
    }
    const reason = 'a value with no finite value, such as a model that contains itself';
    return this.toOmittedValue(property.wireName, reason, context);
  }

  /**
   * Finds why no test of an operation can pass against a mock, whatever values it sends, as a value
   * with no valid derivation that skips its tests and is named `the operation`
   * (`describeOperationSkip`); an empty required form skips only the test with required params.
   *
   * @param method - the method under test.
   * @param context - where the findings are collected, which names the subject; none on the writer
   *   pass.
   * @returns the value, or `null` when the operation's tests can run.
   */
  findOperationSkip(method: IMethodModel, context: ITestValueContext): ITestOmittedValue | null {
    const reason =
      this.describeOperationSkip(method) ??
      describeUnservedResponse(method) ??
      describeRenamedMultipartPart(method, context.model) ??
      describeEmptyRequiredForm(method, context.includesOptional);
    return reason === null ? null : this.toOmittedValue('the operation', reason, context);
  }

  /**
   * Describes a value with no valid derivation (T11, D4; ruling D2-c), located where the findings
   * are collected, which is left out with its nearest optional holder or skips the test.
   *
   * @param name - the property or parameter the value is for.
   * @param reason - why no value is derived, worded to follow `is`.
   * @param context - where the findings are collected, which names the subject; none on the writer
   *   pass.
   * @returns the value, never written.
   */
  toOmittedValue(name: string, reason: string, context: ITestValueContext): ITestOmittedValue {
    return {
      kind: TestValueKind.omitted,
      name,
      reason,
      subject: context.findings?.subject ?? null,
      specPointer: context.findings?.specPointer ?? null,
    };
  }

  /**
   * Records a value no test can send as a `testValue` finding when the finder runs this render, and
   * leaves the value out (`null`). A test being written throws instead: the finder refuses the shape
   * first, so reaching it there is a bug.
   *
   * @param name - the property or parameter the value is for.
   * @param reason - what no value can satisfy, as `a string whose pattern …`.
   * @param context - the render's findings, or none when a test is being written.
   * @returns `null`.
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  recordValueRefusal(name: string, reason: string, context: ITestValueContext): null {
    const { findings } = context;
    if (findings === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        `a test value for ${name}`,
        `${reason}; the unwritable-shape finder refuses this before a test is written, so reaching it is a bug`,
      );
    }
    findings.shapes.push(
      toUnwritableShape(
        UnwritableShapeKind.testValue,
        findings.specPointer,
        `${findings.subject}: ${name} is ${reason}, so no test value satisfies the spec`,
      ),
    );
    return null;
  }

  /**
   * Says why no test of an operation can pass against a mock, worded to follow `is`.
   *
   * @remarks
   * An operation that declares responses, none of them a success (`declaresSuccessResponse`: a
   * `2xx`, `2XX` or `default`), is one no mock answers with success: only errors, or a `101`
   * WebSocket upgrade (T16). An operation whose only security alternative is `{}` (no
   * authentication) still sends the configured credentials at runtime, which the mock refuses; only
   * its tests are skipped (T17, F11, ruling I1). One that also accepts credentials keeps its tests.
   * An operation whose success response is read as a stream, an event stream or JSON Lines (F14), is
   * one the mock has no serializer for (Prism answers 500, "Cannot find serializer"), so its tests
   * are skipped too (M2b task 73), as is one whose success body Prism has no serializer for and no
   * string to send (`describeUnservedResponse`, task 138). `findOperationSkip` also skips a multipart
   * body whose required part the runtime renames (`describeRenamedMultipartPart`) and, in the test
   * with only required params, a required form body sent empty (`describeEmptyRequiredForm`).
   * Whether Stainless skips any of them is UNCONFIRMED.
   *
   * @returns the reason, or `null` when the operation's tests can run.
   */
  private describeOperationSkip(method: IMethodModel): string | null {
    const { responseStatuses, securityAlternatives } = method;
    if (responseStatuses.length > 0 && !declaresSuccessResponse(responseStatuses)) {
      return responseStatuses.includes('101')
        ? 'a WebSocket upgrade (101), which no mock answers'
        : 'declared with no success response, so no mock answers it';
    }
    if (isStreamRead(method)) {
      return `a stream (${method.responseMediaType ?? ''}), which the mock cannot serve`;
    }
    const isUnauthenticated =
      securityAlternatives.length > 0 &&
      securityAlternatives.every((alternative) => alternative.length === 0);
    return isUnauthenticated
      ? 'one with no authentication (its only security alternative is {}), while the test client sends credentials'
      : null;
  }
}
