import type { IScratchConfigBuilder } from '@stainlex/surface';
import type { IToolCommand } from '@stainlex/writer-kit';

/**
 * The new SDK's target-writer type-check, which check 1's compile step runs for a target with no
 * suite (TypeScript): what M6's `diff` hands its baseline compile check for that target.
 */
export interface IParityWriterCheck {
  /** The writer's lint step: `tsc --noEmit -p tsconfig.json` for TypeScript. */
  readonly checkCommands: readonly IToolCommand[];
  /**
   * The writer's check-only configs, built from the SDK model the new SDK was written from, which
   * name stainlex's installed toolchain (the `@types` packages, ts-jest) by absolute path.
   */
  readonly buildConfigFiles: IScratchConfigBuilder;
}
