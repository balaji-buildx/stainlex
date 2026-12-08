import type { PythonApiMdLineService } from '../services/python-api-md-line.service.js';
import type { PythonNamingOverrideService } from '../services/python-naming-override.service.js';

/** The writer services `PythonLanguageProfile` answers through besides its naming and layout services. */
export interface IPythonLanguageProfileParts {
  /** Writes the `api.md` entries. */
  pythonApiMdLineService: PythonApiMdLineService;
  /** Renames the models a `python` `type_name` renames, as the writer does. */
  pythonNamingOverrideService: PythonNamingOverrideService;
}
