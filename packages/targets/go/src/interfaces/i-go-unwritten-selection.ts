/**
 * A surface option the Go writer does not write yet, before it becomes an unwritable shape.
 */
export interface IGoUnwrittenSelection {
  /** What the option asks for. */
  description: string;
  /** The `targets.go.options` key that asks for it, for example `enable_v2`. */
  option: string;
}
