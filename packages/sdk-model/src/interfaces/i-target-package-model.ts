import type { IRegistryPublishingModel } from './i-registry-publishing-model.js';

/**
 * The package one target's SDK is published as, from `targets.<target>.package_name` (F34), and the
 * registries it is published to, from `targets.<target>.publish` (F39).
 */
export interface ITargetPackageModel {
  /** The target, for example `typescript`. */
  target: string;
  /** Its package name, for example `acme` or `@acme/sdk`, which the SDK's own tests import. */
  packageName: string;
  /**
   * The registries the package is published to, in a fixed order: npm for TypeScript (task 579).
   * Empty when the config publishes it nowhere, or to a registry stainlex does not write yet.
   */
  registries: readonly IRegistryPublishingModel[];
}
