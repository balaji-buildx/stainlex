import type { IMockServer } from '@stainlex/mock-server';
import type { IBaselineCheckLimits } from '@stainlex/surface';
import type { IProcessRunner, IToolchain } from '@stainlex/writer-kit';

/**
 * What the composition root hands the migrate module for the parity runner: the process and
 * toolchain services the readers, the compile check and the wire recorder run through, and the mock.
 */
export interface IParityModuleParts {
  /** Runs every reader program, check command and suite command. */
  processRunner: IProcessRunner;
  /** Finds each command's executable. */
  toolchain: IToolchain;
  /** Serves the spec the baseline's tests are answered from. */
  mockServer: IMockServer;
  /** The time and output bounds of one check or suite command. */
  limits: IBaselineCheckLimits;
  /**
   * The process's own `PYTHONPATH`, which each Python tree's import root is put ahead of; `null` when
   * it is not set. Read by the composition root, since no package reads the environment itself.
   */
  inheritedPythonPath: string | null;
}
