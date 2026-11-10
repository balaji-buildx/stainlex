/** One condition a classification rule may give, as the classifier evaluates it. */
export interface IRuleCondition {
  /** Whether the rule gives the condition at all. */
  isGiven: boolean;
  /** Evaluates the condition; read only when it is given. */
  holds: () => boolean;
}
