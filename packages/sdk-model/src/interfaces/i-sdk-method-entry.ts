/**
 * One method an SDK-model diff names, with the config key responsible for it.
 */
export interface ISdkMethodEntry {
  /**
   * The method's identity across the two models: its resource's names then its own, joined with
   * dots, for example `accounts.cards.retrieve`; a method on the client is `$client.health`.
   */
  methodKey: string;
  /**
   * The config key path the method is declared at, for example `resources.accounts.methods.create`,
   * or `null` when the model records none (the operation declares it with `x-stainless-method`).
   * Taken from the side that has the method, the head's for a change.
   */
  configKeyPath: string | null;
}
