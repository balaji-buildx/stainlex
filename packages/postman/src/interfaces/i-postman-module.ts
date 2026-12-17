/**
 * What `IStainlexCore.postman` exposes (F49, design §2.4).
 *
 * @remarks
 * It carries no member yet: the `generate`, `push` and `setup` services join it task by task.
 */
export interface IPostmanModule {
  /** The module's version marker; services replace it as they land. */
  readonly services: readonly never[];
}
