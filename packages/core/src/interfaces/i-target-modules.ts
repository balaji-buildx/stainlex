import type { IConformanceDriver, ITargetWriter } from '@stainlex/writer-kit';

/**
 * The target packages the composition root registers, and what it registers of them.
 */
export interface ITargetModules {
  /** Every target writer, in registry order: TypeScript, then Python. */
  writers: ITargetWriter[];
  /** Every conformance driver, in the same order. */
  drivers: IConformanceDriver[];
}
