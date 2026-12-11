/** One environment value the monitor must never print. */
export interface IRedactedSecret {
  /** The environment name; the value is written back as `{{env.NAME}}`. */
  name: string;
  /** The secret itself, held in memory only and never serialised. */
  value: string;
}
