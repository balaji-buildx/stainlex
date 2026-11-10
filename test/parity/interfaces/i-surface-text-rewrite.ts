/**
 * One rewrite a classification rule applies to both sides of a difference before it compares them
 * (`ISurfaceClassificationRule.causeRewrites`): it removes one difference the rule's cause explains,
 * such as a namespace path the reference reads or a numbered name the generated SDK writes.
 */
export interface ISurfaceTextRewrite {
  /** What to rewrite; a global pattern rewrites every match. */
  pattern: RegExp;
  /** What it becomes, with `$1`-style groups. */
  replacement: string;
}
