import type { IMethodModel } from '@stainlex/sdk-model';

/** What a method's params argument is written from (`renderParamsArgument`). */
export interface IParamsArgumentSource {
  /**
   * The params type's name: the method's, or a dual-mode method's split base, the union of its
   * streaming and non-streaming params (F14); `null` when the SDK model names none.
   */
  paramsTypeName: string | null;
  /** The argument's name (`body`, `query` or `params`). */
  paramsArgument: string;
  /**
   * Whether the caller must pass it: one of its fields is required or soft-required, or the method
   * is dual-mode, whose streaming params require the discriminator.
   */
  isParamsRequired: boolean;
  /**
   * The method. An optional argument also takes `null`, except on the stream of a
   * `text/event-stream` response with no `streaming` block (`isUnconfiguredEventStream`), as
   * hypeman-ts writes `query: InstanceLogsParams | undefined = {}` there and `| null | undefined` on
   * every other optional params argument (`src/resources/instances/instances.ts:65,130,163@22f83f9d`;
   * H-M7 5).
   */
  method: IMethodModel;
}
