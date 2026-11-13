import type { PythonAnnotationService } from '../services/python-annotation.service.js';
import type { PythonClassService } from '../services/python-class.service.js';
import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { PythonNamingService } from '../services/python-naming.service.js';
import type { TypesModuleService } from '../services/types-module.service.js';

/**
 * The services the `types/` module writers (`ModelFileService`, `ParamsFileService`) are built from.
 */
export interface ITypesFileParts {
  /** Lists what is written and names each module. */
  pythonLayoutService: PythonLayoutService;
  /** Names the params types. */
  pythonNamingService: PythonNamingService;
  /** Writes annotations. */
  pythonAnnotationService: PythonAnnotationService;
  /** Writes classes and their inline objects' classes. */
  pythonClassService: PythonClassService;
  /** Assembles each module. */
  typesModuleService: TypesModuleService;
}
