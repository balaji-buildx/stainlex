import type { SpecPointerService } from '@stainlex/openapi';
import type { OutputFileWriterService } from '@stainlex/writer-kit';

import type { TargetCheckService } from '../services/target-check.service.js';
import type { IWriterArtefacts } from './i-writer-artefacts.js';

/**
 * The collaborators of the write-targets stage, grouped so the constructor stays within the
 * parameter cap.
 */
export interface ITargetBuildParts {
  /**
   * Every registered writer with the artefacts built from its language profile, in registry
   * order, which is the order targets are written in.
   */
  writerArtefacts: readonly IWriterArtefacts[];
  /** Swaps a target's files into its output path in one step. */
  outputFileWriterService: OutputFileWriterService;
  /** Runs a prepared target's checks: lint, the README blocks and test. */
  targetCheckService: TargetCheckService;
  /** The generator's version, named in every generated file's header. */
  generatorVersion: string;
  /** Locates each unwritable shape at its spec node. */
  specPointerService: SpecPointerService;
}
