/** The arguments of a generated service method, in call order, before the options. */
export interface IGoMethodArguments {
  /** Each argument as declared, for example `ctx context.Context` or `query CardListParams`. */
  declarations: readonly string[];
  /** Each argument's name, for passing them on, for example `ctx` or `query`. */
  names: readonly string[];
}
