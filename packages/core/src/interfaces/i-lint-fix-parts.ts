import type { ConfigFixPatchService } from '@stainlex/config';

import type { IBuildRequest } from './i-build-request.js';
import type { ILintWithInputs } from './i-lint-with-inputs.js';

/**
 * The collaborators of `LintFixService`.
 */
export interface ILintFixParts {
  /** One `lint` run that also returns the files it read and the root its locations are relative to. */
  lint: (request: IBuildRequest) => Promise<ILintWithInputs>;
  /** Applies a diagnostic's machine-applicable patch to config text. */
  configFixPatchService: ConfigFixPatchService;
}
