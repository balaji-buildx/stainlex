import type { ITypescriptModule } from '@stainlex/target-typescript';
import type { IConformanceDriver, ITargetWriter } from '@stainlex/writer-kit';

/**
 * The target packages the composition root registers, and what it registers of them.
 */
export interface ITargetModules {
  /** The TypeScript package, whose writer and naming service the artefacts still read. */
  typescriptModule: ITypescriptModule;
  /** Every target writer, in registry order: TypeScript, then Python. */
  writers: ITargetWriter[];
  /** Every conformance driver, in the same order. */
  drivers: IConformanceDriver[];
}
