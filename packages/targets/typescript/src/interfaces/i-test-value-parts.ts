import type { ComposedTypeService } from '../services/composed-type.service.js';
import type { FieldSelectionService } from '../services/field-selection.service.js';
import type { ObjectVariantService } from '../services/object-variant.service.js';
import type { ScalarValueService } from '../services/scalar-value.service.js';
import type { TestValueEntryService } from '../services/test-value-entry.service.js';
import type { TestValueFindingService } from '../services/test-value-finding.service.js';
import type { TestValueMatchService } from '../services/test-value-match.service.js';
import type { TestValueOmissionService } from '../services/test-value-omission.service.js';
import type { TestValueVariantService } from '../services/test-value-variant.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services `TestValueService` runs.
 *
 * @remarks
 * Grouped because they travel together and the constructor would otherwise pass the parameter cap.
 */
export interface ITestValueParts {
  /** Cases the property keys and the option labels. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Derives the value of a primitive, an enum member or a constant. */
  scalarValueService: ScalarValueService;
  /** Names the model a reference is filled from. */
  typePositionService: TypePositionService;
  /** Decides the value a composition of scalars takes. */
  composedTypeService: ComposedTypeService;
  /** Records a value no test can send, for the finder. */
  testValueFindingService: TestValueFindingService;
  /** Decides which fields of an object a test fills. */
  fieldSelectionService: FieldSelectionService;
  /** Merges the object variant a test value takes of a union an object composes. */
  objectVariantService: ObjectVariantService;
  /** Gives an object's selected own properties their entries. */
  testValueEntryService: TestValueEntryService;
  /** Chooses the variant of a union a test value takes. */
  testValueVariantService: TestValueVariantService;
  /** Decides whether a value, such as a spec example, may satisfy a type (T8b). */
  testValueMatchService: TestValueMatchService;
  /** Takes what has no valid derivation out of a value (T11). */
  testValueOmissionService: TestValueOmissionService;
}
