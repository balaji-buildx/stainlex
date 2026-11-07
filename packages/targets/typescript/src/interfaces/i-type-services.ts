import type { ComposedTypeService } from '../services/composed-type.service.js';
import type { EndpointTestFileService } from '../services/endpoint-test-file.service.js';
import type { TypeDeclarationService } from '../services/type-declaration.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TestValueService } from '../services/test-value.service.js';
import type { TypeShapeService } from '../services/type-shape.service.js';

/**
 * The services that write types and generated tests, built together because they share one literal
 * writer, one composed type writer and one type position service.
 */
export interface ITypeServices {
  /** Declares and writes the types. */
  typeDeclarationService: TypeDeclarationService;
  /** Writes each endpoint's generated test file. */
  endpointTestFileService: EndpointTestFileService;
  /** Writes the value of a generated test's required client option. */
  testValueService: TestValueService;
  /** Lists what a type, an object or a namespace of nested types cannot hold. */
  typeShapeService: TypeShapeService;
  /** Builds the scope each type is written in. */
  typePositionService: TypePositionService;
  /** Writes and refuses compositions. */
  composedTypeService: ComposedTypeService;
}
