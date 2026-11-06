import type { IPropertyModel } from '@stainlex/sdk-model';

import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import type { TestValue } from '../interfaces/i-test-value.js';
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
   * Records a composition no one value satisfies as an `unsatisfiableComposition` finding when the finder
   * runs this render, and gives `{}`, which no test uses. The caller has already resolved the
   * composition (`ComposedTypeService.resolveScalarComposition`), so its refusal is used as given
   * rather than resolved again. A test being written throws instead: the finder refuses the shape
   * first, so reaching it there is a bug.
   *
   * @param refusal - why no value is proved, as the resolution wrote it.
   * @param context - the render's findings, or none when a test is being written.
   * @returns `{}`, an object with no entry.
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  recordScalarRefusal(refusal: string | null, context: ITestValueContext): TestValue {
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
   * Keeps a property's value, or records a required, non-nullable property that has no finite
   * value (a model that contains itself, cut at its second appearance) as a `testValue` finding,
   * unless rendering the value already recorded its own. Such a property cannot be left out, and
   * leaving it out silently would surface only as an unlocated compile error (P1). An optional
   * property with no finite value has no valid derivation (ruling D4-a), so it is left out with a
   * `Test/ValueOmitted` warning, never silently.
   *
   * @param property - the property.
   * @param value - its value, or `null` when it has none.
   * @param shapeCount - how many findings were recorded before the value was rendered.
   * @param context - the render's findings, or none when a test is being written.
   * @returns the value, an omitted value for an optional property with none, or `null` when the
   *   property is left out.
   * @throws UnwritableSdkModelException when such a property is met and no finding is being
   *   collected.
   */
  recordUnfilledRequired(
    property: IPropertyModel,
    value: TestValue | null,
    shapeCount: number,
    context: ITestValueContext,
  ): TestValue | null {
    const isRecorded = (context.findings?.shapes.length ?? 0) > shapeCount;
    if (value !== null || isRecorded) {
      return value;
    }
    const reason = 'a value with no finite value, such as a model that contains itself';
    if (!property.isRequired) {
      return this.toOmittedValue(property.wireName, reason, context);
    }
    return property.type.isNullable
      ? null
      : this.recordValueRefusal(
          property.wireName,
          'a required value with no finite value, such as a model that contains itself',
          context,
        );
  }

  /**
   * Records a value no test can send as a `testValue` finding when the finder runs this render, and
   * leaves the value out (`null`). A test being written throws instead: the finder refuses the shape
   * first, so reaching it there is a bug.
   *
   * @param name - the property or parameter the value is for.
   * @param reason - what no value can satisfy, as `a string whose pattern …`.
   * @returns `null`.
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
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
}
