import type { IArtefactsModule } from '@stainlex/artefacts';
import type { SpecPointerService } from '@stainlex/openapi';
import type { TypeScriptWriter } from '@stainlex/target-typescript';
import type { ITargetWriter, OutputFileWriterService } from '@stainlex/writer-kit';

import type { TargetCheckService } from '../services/target-check.service.js';

/**
 * The collaborators of the write-targets stage, grouped so the constructor stays within the
 * parameter cap.
 */
export interface ITargetBuildParts {
  /** Every registered writer, in registry order, which is the order targets are written in. */
  writers: readonly ITargetWriter[];
  /** The TypeScript writer: the target the M0 artefacts (package files, README) belong to. */
  typeScriptWriter: TypeScriptWriter;
  /** The services that write the files beside an SDK's source. */
  artefactsModule: IArtefactsModule;
  /** Swaps a target's files into its output path in one step. */
  outputFileWriterService: OutputFileWriterService;
  /** Runs a prepared target's checks: lint, the README blocks and test. */
  targetCheckService: TargetCheckService;
  /** The generator's version, named in every generated file's header. */
  generatorVersion: string;
  /** Locates each unwritable shape at its spec node. */
  specPointerService: SpecPointerService;
}
