import type { IRegistryPublisher } from '@stainlex/release';

/** A registry publisher, and the target whose output carries its files (F39, task 579). */
export interface ITargetRegistryPublisher {
  /** The target, for example `typescript`. */
  target: string;
  /** The adapter, for example the npm publisher. */
  registryPublisher: IRegistryPublisher;
}
