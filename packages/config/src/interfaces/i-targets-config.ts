import type { IPythonTargetConfig } from './i-python-target-config.js';
import type { ISkippableTargetConfig } from './i-skippable-target-config.js';
import type { ITypeScriptTargetConfig } from './i-typescript-target-config.js';

/**
 * The `targets` section of `stainless.yml`, as far as stainlex models it.
 *
 * @remarks
 * Every documented target name is listed, because `skip` is honoured on each of them (F20). Only
 * the targets with a writer model more than `skip`. Any other key is still accepted by the schema
 * and is reported by `UnhonouredKeyReportService`, never rejected. The index signature lets a caller
 * walk every listed target and read its `skip`.
 */
export interface ITargetsConfig extends Readonly<
  Record<string, ISkippableTargetConfig | undefined>
> {
  /** The TypeScript target. */
  readonly typescript?: ITypeScriptTargetConfig;
  /** The Python target. Modelled only as far as its edition and `skip`. */
  readonly python?: IPythonTargetConfig;
  /** The Node target. */
  readonly node?: ISkippableTargetConfig;
  /** The Go target. */
  readonly go?: ISkippableTargetConfig;
  /** The Java target. */
  readonly java?: ISkippableTargetConfig;
  /** The Kotlin target. */
  readonly kotlin?: ISkippableTargetConfig;
  /** The Ruby target. */
  readonly ruby?: ISkippableTargetConfig;
  /** The PHP target. */
  readonly php?: ISkippableTargetConfig;
  /** The C# target. */
  readonly csharp?: ISkippableTargetConfig;
  /** The Terraform target. */
  readonly terraform?: ISkippableTargetConfig;
  /** The CLI target. */
  readonly cli?: ISkippableTargetConfig;
  /** The OpenAPI target. */
  readonly openapi?: ISkippableTargetConfig;
  /** The SQL target. */
  readonly sql?: ISkippableTargetConfig;
}
