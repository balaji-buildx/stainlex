import type { NamingOverrideExtensionService } from '../services/naming-override-extension.service.js';
import type { PropertyExtensionService } from '../services/property-extension.service.js';
import type { SchemaExtensionService } from '../services/schema-extension.service.js';
import type { UnionModelService } from '../services/union-model.service.js';

/**
 * The services that read a schema's extensions, built together because each takes the one before.
 */
export interface ISchemaReaderServices {
  /** Reads the extensions any schema carries. */
  schemaExtensionService: SchemaExtensionService;
  /** Reads a schema's naming overrides and hands them to the type that carries them. */
  namingOverrideExtensionService: NamingOverrideExtensionService;
  /** Builds union types, reading each variant's extensions. */
  unionModelService: UnionModelService;
  /** Reads a property's extensions. */
  propertyExtensionService: PropertyExtensionService;
}
