import { type IMethodModel, StreamFormat } from '@stainlex/sdk-model';

/**
 * What a streaming method's Go name adds to its method's: `NewStreaming` beside `New` for a stream a
 * param switches on (A:message.go:81@80df704), and `EventsStreaming` for one that always streams
 * (H:build.go:83@8dd4897), with no twin.
 */
export const goStreamingMethodSuffix = 'Streaming';

/** The runtime package each stream format is read through: `packages/ssestream` or `packages/jsonl`. */
export const goStreamPackageNames: Readonly<Record<StreamFormat, string>> = {
  [StreamFormat.sse]: 'ssestream',
  [StreamFormat.jsonl]: 'jsonl',
};

/**
 * The `Accept` header a stream no param switches on prepends: `text/event-stream`
 * (H:build.go:89@8dd4897) and `application/x-jsonl` (A:messagebatch.go:164@80df704). Each pin's
 * spec names the same media type, so whether Stainless writes the spec's or a fixed one is
 * UNCONFIRMED; these are the observed literals.
 */
export const goStreamAcceptMediaTypes: Readonly<Record<StreamFormat, string>> = {
  [StreamFormat.sse]: 'text/event-stream',
  [StreamFormat.jsonl]: 'application/x-jsonl',
};

/** The JSON Lines runtime file, in `runtime/optional/`, which an SDK ships only with a JSON Lines method. */
export const goJsonLinesRuntimePath = 'packages/jsonl/jsonl.go';

/** The template slot of `packages/ssestream/ssestream.go`'s event loop. */
export const goSseHandlersSlot = 'sse-event-handlers';

/** The template slot of `packages/jsonl/jsonl.go`'s line loop. */
export const goJsonLinesHandlersSlot = 'jsonl-line-handlers';

/**
 * Whether a method always streams (F14: `param_discriminator: null`, or a JSON Lines response with
 * no `streaming` block): Go then writes only its `<Method>Streaming` method, as H writes
 * `EventsStreaming` with no `Events` (H:build.go:83@8dd4897).
 *
 * @param method - a written method.
 * @returns whether it streams and no param switches it.
 */
export const isStreamOnly = ({ streaming }: IMethodModel): boolean =>
  streaming !== null && streaming.paramDiscriminator === null;
