/**
 * One `readme.example_types.<form>` entry: the model used to illustrate a kind of type (F34).
 */
export interface IReadmeExampleTypeConfig {
  /** The kind of reference. UNCONFIRMED (shape-derived): the reference shows only `type: model`. */
  readonly type?: 'model';
  /** The dotted path of the model, such as `cards.transactions.transaction`. */
  readonly model?: string;
  /** The property to show, for every form but `enum`. */
  readonly property?: string;
  /** The enum member to show, for `enum`. */
  readonly option?: string;
}
