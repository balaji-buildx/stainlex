import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { PythonNamingService } from '../services/python-naming.service.js';
import type { ResourceMethodService } from '../services/resource-method.service.js';
import type { ResourceWrapperService } from '../services/resource-wrapper.service.js';
import type { TypesModuleService } from '../services/types-module.service.js';

/**
 * The services `ResourceFileService` is built from.
 */
export interface IResourceFileParts {
  /** Names the classes. */
  pythonNamingService: PythonNamingService;
  /** Lists the written methods. */
  pythonLayoutService: PythonLayoutService;
  /** Writes each method. */
  resourceMethodService: ResourceMethodService;
  /** Writes the response wrappers. */
  resourceWrapperService: ResourceWrapperService;
  /** Writes the import statements. */
  typesModuleService: TypesModuleService;
}
