import { ConfigFixPatchService, KeyPathService } from '@stainlex/config';
import {
  DiagnosticSeverity,
  FixOperationKind,
  type IDiagnostic,
  type IFixPatch,
} from '@stainlex/diagnostics';
import { YamlEditService } from '@stainlex/source-positions';

import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';

/** A patch of one `set`: any patch will do, since the fakes below ignore its operations. */
const anyPatch: IFixPatch = {
  operations: [{ kind: FixOperationKind.set, keyPath: 'readme', value: {} }],
};

/**
 * A patch service whose patch never settles: every application appends a line, so the text differs
 * from the one before however often it runs.
 */
export class AppendingConfigFixPatchService extends ConfigFixPatchService {
  constructor() {
    super(new KeyPathService(), new YamlEditService());
  }

  override applyFixPatch(text: string): string {
    return `${text}# patched\n`;
  }
}

/**
 * A lint run with one diagnostic, patched, whose config location names `file`.
 *
 * @param rootDirectory - the workspace root, absolute and POSIX.
 * @param file - the diagnostic's config location file, relative to the root.
 * @param configPath - the run's discovered config, absolute and POSIX.
 */
export function createPatchedRun(
  rootDirectory: string,
  file: string,
  configPath: string | null,
): ILintWithInputs {
  const diagnostic: IDiagnostic = {
    code: 'Config/DefaultApplied',
    severity: DiagnosticSeverity.note,
    message: 'a fixable finding',
    location: {
      spec: null,
      config: { file, line: 1, column: 1, keyPath: 'readme' },
      surface: null,
    },
    target: null,
    fix: null,
    patch: anyPatch,
  };
  const outcome: IBuildOutcome = {
    diagnostics: [diagnostic],
    writtenTargets: [],
    failedTargets: [],
    error: null,
    isFailing: false,
  };
  return { outcome, inputPaths: [], areInputPathsComplete: true, rootDirectory, configPath };
}
