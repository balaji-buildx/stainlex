import type { SuppressionKind } from '../enums/suppression-kind.enum.js';
import type { IConfigLocation } from './i-config-location.js';

/**
 * One place a diagnostic code is suppressed, already read out of the config's vocabulary.
 */
export interface ISuppressionRule {
  /** The suppressed code. */
  code: string;
  /** Where the rule applies. */
  kind: SuppressionKind;
  /**
   * What `kind` narrows to, or `null` for `everywhere`. For `location`, a spec JSON pointer (it
   * starts with `/`), a config key path or a surface symbol written `<target>:<symbol>` (F41, the
   * acknowledgement of a break); for `target`, the target's name.
   */
  value: string | null;
  /**
   * A target the diagnostic must also be for, or `null`. Set only with a `location` rule that
   * names both, which matches only a diagnostic matching both.
   */
  target: string | null;
  /**
   * Why the owner accepts what the rule silences, or `null` when the entry gives none. An
   * acknowledged break is reported with it (F41).
   */
  reason: string | null;
  /** Where the rule is written in the config, so a stale rule can be pointed at. */
  ruleLocation: IConfigLocation | null;
}
