import type { ISdkModel } from '@stainlex/sdk-model';

import type { ITestValueFindings } from './i-test-value-findings.js';
import type { ITestValueTypeReader } from '../ports/test-value-type-reader.port.js';

/**
 * What deriving a test value depends on besides the type: whether to fill optional fields, the SDK
 * model to look a referenced model up in, the reader of the position the value is written in, and the
 * models already being filled.
 */
export interface ITestValueContext {
  /** Whether optional properties are filled as well as required ones. */
  includesOptional: boolean;
  /** The SDK model, to look a referenced model up. */
  model: ISdkModel;
  /**
   * Reads the types where the value is written (`ITestValueTypeReader`). A test sends a request, so
   * a reference to a model with a params model is filled from the params model; inside a declared
   * model the position is its authored one.
   */
  typeReader: ITestValueTypeReader;
  /**
   * Whether the value is a path, query, header or cookie parameter, which the mock receives as text
   * and coerces to each type before validating, so a `oneOf` value is judged as that text (D3 I2);
   * `false` for a body value.
   */
  isCoerced: boolean;
  /** The models being filled, outermost first, which ends a model that contains itself. */
  modelsInProgress: readonly string[];
  /**
   * Where a shape no value can be given is recorded, for the finder; `null` when a test is written,
   * which throws for such a shape because the finder refused it first.
   */
  findings: ITestValueFindings | null;
}
