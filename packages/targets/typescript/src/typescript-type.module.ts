import { createTestValueModule } from '@stainlex/writer-kit';

import { typescriptTarget } from './constants/typescript-target.constant.js';
import type { ITypeServices } from './interfaces/i-type-services.js';
import { ComposedTypeService } from './services/composed-type.service.js';
import { IndexSignatureService } from './services/index-signature.service.js';
import { EndpointTestFileService } from './services/endpoint-test-file.service.js';
import { EndpointTestSkipService } from './services/endpoint-test-skip.service.js';
import { LiteralTypeService } from './services/literal-type.service.js';
import type { NestedTypeDeclarationService } from './services/nested-type-declaration.service.js';
import { ScalarCompositionService } from './services/scalar-composition.service.js';
import type { SourceFileRendererService } from './services/source-file-renderer.service.js';
import { TestValueService } from './services/test-value.service.js';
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
  const { parts: testValueParts, testValueDeriverService } =
    createTestValueModule(typescriptTarget);
  const testValueService = new TestValueService(
    testValueParts,
    testValueDeriverService,
    typeScriptNamingService,
    literalTypeService,
  );
  return {
    typeDeclarationService,
    testValueService,
    endpointTestFileService: new EndpointTestFileService({
      typeScriptNamingService,
      testValueFindingService: testValueParts.testValueFindingService,
      testValueService,
      testValueDeriverService,
      typePositionService,
      composedTypeService,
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
