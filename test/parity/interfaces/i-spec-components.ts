/** An OpenAPI document's `components`: all the config-input measurement reads of a pinned spec. */
export interface ISpecComponents {
  /** Each schema component by name; absent when the document declares none. */
  schemas?: Readonly<Record<string, object>>;
}
