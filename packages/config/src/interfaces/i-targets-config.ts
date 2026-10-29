import type { IPythonTargetConfig } from './i-python-target-config.js';
import type { ITypeScriptTargetConfig } from './i-typescript-target-config.js';

/**
 * The `targets` section of `stainless.yml`, as far as M0 models it.
 *
 * @remarks
 * Only targets with a writer are modelled. Every other target name is still accepted by the schema
 * and is reported by `UnhonouredKeyReportService`, never rejected.
 */
export interface ITargetsConfig {
  /** The TypeScript target. */
  readonly typescript?: ITypeScriptTargetConfig;
  /** The Python target. Modelled only as far as its edition. */
  readonly python?: IPythonTargetConfig;
}
