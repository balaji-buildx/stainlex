import type { ITestValueParts } from './interfaces/i-test-value-parts.js';
import type { ITypeServices } from './interfaces/i-type-services.js';
import { ComposedTypeService } from './services/composed-type.service.js';
import { IndexSignatureService } from './services/index-signature.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { EndpointTestSkipService } from './services/endpoint-test-skip.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import type { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { PatternCharacterService } from './services/pattern-character.service.js';
import { PatternValueService } from './services/pattern-value.service.js';
import { ScalarCompositionService } from './services/scalar-composition.service.js';
import { ScalarValueService } from './services/scalar-value.service.js';
import type { SourceFileRendererService } from './services/source-file-renderer.service.js';
import { TestValueListService } from './services/test-value-list.service.js';
import { TestValueObjectService } from './services/test-value-object.service.js';
import { TestValueOmissionService } from './services/test-value-omission.service.js';
import { TestValueVariantService } from './services/test-value-variant.service.js';
import { TestValueEntryService } from './services/test-value-entry.service.js';
import { TestValueMatchService } from './services/test-value-match.service.js';
import { ScalarMatchService } from './services/scalar-match.service.js';
import { TestValueCandidateService } from './services/test-value-candidate.service.js';
import { TestValueService } from './services/test-value.service.js';
import { TestValueFindingService } from './services/test-value-finding.service.js';
import { FieldSelectionService } from './services/field-selection.service.js';
import { ObjectVariantService } from './services/object-variant.service.js';
import { TypeDeclarationService } from './services/type-declaration.service.js';
import { TypePositionService } from './services/type-position.service.js';
import type { TypeScriptNamingService } from './services/typescript-naming.service.js';
import { TypeShapeService } from './services/type-shape.service.js';

/**
 * Wires the type writer, the endpoint test writer (through its test value writer) and the type
 * shape lister around one shared literal writer, one shared composed type writer and one shared
 * type position service, so enums and constants are written as the same literals in a declaration
 * and in a generated test, a composition is written and refused by one rule, and a model is written
 * as its params model in every request position by one rule.
 *
 * @param typeScriptNamingService - cases property names and option labels.
 * @param nestedTypeDeclarationService - declares the namespaces of nested types.
 * @param sourceFileRendererService - writes the doc comments of models and properties.
 * @returns the type declaration, endpoint test file, test value, type shape and type position
 * services.
 */
export function createTypeServices(
  typeScriptNamingService: TypeScriptNamingService,
  nestedTypeDeclarationService: NestedTypeDeclarationService,
  sourceFileRendererService: SourceFileRendererService,
): ITypeServices {
  const literalTypeService = new LiteralTypeService();
  const typePositionService = new TypePositionService(typeScriptNamingService);
  const indexSignatureService = new IndexSignatureService();
  const composedTypeService = new ComposedTypeService(
    typePositionService,
    indexSignatureService,
    new ScalarCompositionService(),
  );
  const typeDeclarationService = new TypeDeclarationService({
    typeScriptNamingService,
    nestedTypeDeclarationService,
    literalTypeService,
    composedTypeService,
    indexSignatureService,
    typePositionService,
    sourceFileRendererService,
  });
  const testValueParts = createTestValueParts(
    typeScriptNamingService,
    literalTypeService,
    typePositionService,
    composedTypeService,
  );
  const testValueService = new TestValueService(
    testValueParts,
    new TestValueObjectService(testValueParts),
    new TestValueListService(testValueParts),
  );
  return {
    typeDeclarationService,
    testValueService,
    endpointTestFileService: new EndpointTestFileService({
      typeScriptNamingService,
      testValueFindingService: testValueParts.testValueFindingService,
      testValueService,
      typePositionService,
      endpointTestSkipService: new EndpointTestSkipService(),
    }),
    typeShapeService: new TypeShapeService(
      typeDeclarationService,
      nestedTypeDeclarationService,
      composedTypeService,
      typePositionService,
    ),
    typePositionService,
    composedTypeService,
  };
}

/**
 * Wires the services that write a generated test's values around the shared literal, type position
 * and composed type writers, so a test writes an enum, a constant and a composition by the rules
 * the declarations use.
 *
 * @param typeScriptNamingService - cases property names and option labels.
 * @param literalTypeService - writes enums and constants as literals.
 * @param typePositionService - builds the scope each type is written in.
 * @param composedTypeService - writes and refuses compositions.
 * @returns the test value parts.
 */
function createTestValueParts(
  typeScriptNamingService: TypeScriptNamingService,
  literalTypeService: LiteralTypeService,
  typePositionService: TypePositionService,
  composedTypeService: ComposedTypeService,
): ITestValueParts {
  const patternValueService = new PatternValueService(new PatternCharacterService());
  const scalarValueService = new ScalarValueService(literalTypeService, patternValueService);
  const testValueFindingService = new TestValueFindingService();
  const testValueOmissionService = new TestValueOmissionService();
  const testValueMatchService = new TestValueMatchService(
    typePositionService,
    new ScalarMatchService(patternValueService),
  );
  return {
    typeScriptNamingService,
    scalarValueService,
    typePositionService,
    composedTypeService,
    testValueFindingService,
    fieldSelectionService: new FieldSelectionService(),
    objectVariantService: new ObjectVariantService(),
    testValueEntryService: new TestValueEntryService(testValueFindingService),
    testValueVariantService: new TestValueVariantService(
      testValueMatchService,
      new TestValueCandidateService(scalarValueService, typePositionService),
      testValueOmissionService,
    ),
    testValueMatchService,
    testValueOmissionService,
  };
}
