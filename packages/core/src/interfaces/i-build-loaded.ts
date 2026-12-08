import type {
  IConfigDocument,
  IResolvedEditions,
  IStainlessConfig,
  IWorkspace,
} from '@stainlex/config';
import type { ISpecDocument } from '@stainlex/openapi';

/**
 * What the source stages had loaded, whether or not every stage passed: the workspace once
 * discovery returned, the config once it was read, and each later part once it was produced.
 *
 * @remarks
 * `migrate` reports what was found even when a later stage failed, so only the parts that failed
 * are `null`.
 */
export interface IBuildLoaded {
  /** The discovered workspace. */
  workspace: IWorkspace;
  /** The config as read, valid or not. */
  configDocument: IConfigDocument;
  /** The validated config, or `null` when it did not validate. */
  config: IStainlessConfig | null;
  /** The resolved editions, or `null` when the config did not validate. */
  editions: IResolvedEditions | null;
  /** The loaded spec, or `null` until it loads and when it does not. */
  spec: ISpecDocument | null;
}

/**
 * The part of {@link IBuildLoaded} the config stages produce.
 */
export type IBuildLoadedConfig = Pick<IBuildLoaded, 'configDocument' | 'config' | 'editions'>;
