import type { ModelFileService } from '../services/model-file.service.js';
import type { ParamsFileService } from '../services/params-file.service.js';
import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { TypesIndexService } from '../services/types-index.service.js';

/**
 * The `types/` services the specs drive directly (test support, built by
 * `createTestTypesServices`).
 */
export interface ITestTypesServices {
  /** Lists what is written. */
  pythonLayoutService: PythonLayoutService;
  /** Writes the models and their params twins. */
  modelFileService: ModelFileService;
  /** Writes the methods' params types. */
  paramsFileService: ParamsFileService;
  /** Writes the index files. */
  typesIndexService: TypesIndexService;
}
