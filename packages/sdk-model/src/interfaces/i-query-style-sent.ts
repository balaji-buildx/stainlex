/**
 * What the generated SDK sends for one kind of query value, and so what a spec's `style` and
 * `explode` must say to match it (F19).
 */
export interface IQueryStyleSent {
  /**
   * The OpenAPI `style` that serialises a value this way, or `null` when no style does (the
   * `indices` and `brackets` array formats, the `dots` nested format), so any written style or
   * `explode` differs.
   */
  style: string | null;
  /** The OpenAPI `explode` that serialises a value this way, or `null` when it makes no difference. */
  explode: boolean | null;
  /** A sentence fragment saying what is sent, for the finding; `{name}` stands for the parameter. */
  description: string;
  /** How to make the spec say what is sent. */
  fix: string;
}
