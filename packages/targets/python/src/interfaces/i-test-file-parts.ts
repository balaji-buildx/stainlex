import type { ModelNamingService } from '@stainlex/sdk-model';

import type { ModelFileService } from '../services/model-file.service.js';
import type { PythonLayoutService } from '../services/python-layout.service.js';
import type { PythonMethodTestService } from '../services/python-method-test.service.js';

/** The services `PythonTestFileService` writes the test suite with. */
export interface ITestFileParts {
  /** Lists the written resources and methods. */
  pythonLayoutService: PythonLayoutService;
  /** Maps the written models by name. */
  modelFileService: ModelFileService;
  /** Writes each method's tests. */
  pythonMethodTestService: PythonMethodTestService;
  /** Singularises a resource's name and words an option's placeholder value. */
  modelNamingService: ModelNamingService;
}
