import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITestValueContext } from '../interfaces/i-test-value-context.js';
import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { toUnwritableShape } from '../constants/unwritable-shape-owners.constant.js';
import { UnwritableShapeKind, UnwritableSdkModelException } from '@stainlex/writer-kit';
import type { ComposedTypeService } from './composed-type.service.js';

/**
 * Records the values `TestValueService` cannot give as findings for the unwritable-shape finder,
 * which runs the same render the writer runs, and throws when a test is being written.
 */
export class TestValueFindingService {
  /**
   * @param composedTypeService - lists the findings of a composition of scalars.
   */
  constructor(private readonly composedTypeService: ComposedTypeService) {}

  /**
   * Records a composition of scalars no one value satisfies as a finding when the finder runs this
   * render, and writes `{}`, which no test uses. A test being written throws instead: the finder
   * refuses the shape first, so reaching it there is a bug.
   *
   * @throws UnwritableSdkModelException when no finding is being collected.
   */
  recordScalarRefusal(
    source: IComposedTypeSource,
    refusal: string | null,
    context: ITestValueContext,
  ): string {
    const { findings } = context;
    if (findings === null) {
      throw new UnwritableSdkModelException(
        typescriptTarget,
        'a composition of scalars',
        `${refusal ?? 'no value satisfies every part'}; the unwritable-shape finder refuses this before a test is written, so reaching it is a bug`,
      );
    }
    findings.shapes.push(
      ...this.composedTypeService.listScalarShapes(
        findings.subject,
        source,
        context.typeScope,
        findings.specPointer,
      ),
    );
    return '{}';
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
