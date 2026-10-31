import type { IStainlessConfig } from './i-stainless-config.js';

/**
 * The sections that may be left out of a config, each as the value an absent one takes.
 *
 * @remarks
 * The Stainless schema requires all three, so `ConfigValidationService` fills a missing one and
 * raises `Config/DefaultApplied`. Derived from `IStainlessConfig`, so the two cannot drift.
 */
export type DefaultSections = Required<
  Pick<IStainlessConfig, 'environments' | 'resources' | 'readme'>
>;
