import type { IPypiPublishConfig } from './i-pypi-publish-config.js';
import type { ISharedPublishConfig } from './i-shared-publish-config.js';

/**
 * The `targets.python.publish` section of `stainless.yml`, as far as the publish workflows read it
 * (F39, M6 task 580).
 */
export interface IPythonPublishConfig extends ISharedPublishConfig {
  /** Publishes to PyPI: `true`, `false`, or the object form with its auth method and environment. */
  readonly pypi?: boolean | IPypiPublishConfig;
}
