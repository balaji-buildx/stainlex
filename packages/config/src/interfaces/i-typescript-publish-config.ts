import type { INpmPublishConfig } from './i-npm-publish-config.js';
import type { IReleasePublishConfig } from './i-release-publish-config.js';

/**
 * The `targets.typescript.publish` section of `stainless.yml`, as far as the publish workflows read
 * it (F39, M6 task 579).
 */
export interface ITypeScriptPublishConfig {
  /** Publishes to npm: `true`, `false`, or the object form with its auth method and environment. */
  readonly npm?: boolean | INpmPublishConfig;
  /** The release automation of the repo (F38). */
  readonly release?: IReleasePublishConfig;
}
