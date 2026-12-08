/**
 * Methods of one resource that take the same Go name, which Go cannot declare twice.
 */
export interface IGoMethodNameCollision {
  /** The Go name they share, for example `Get`. */
  goName: string;
  /** Their config names, in config order, for example `retrieve` and `get`. */
  methodNames: string[];
}
