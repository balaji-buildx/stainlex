import type { IClientWrapperKind } from '../interfaces/i-client-wrapper-kind.js';

/**
 * The two wrapper classes of a client class: the raw one and the streamed one, which a resource's
 * wrapper of the same kind is built from (`I _client.py:439-476,513-549@12b6674`). Note the client's
 * streaming wrapper ends `WithStreamedResponse`, where a resource's ends `WithStreamingResponse`.
 */
export const clientWrapperKinds: readonly IClientWrapperKind[] = [
  {
    propertyName: 'with_raw_response',
    classNameSuffix: 'WithRawResponse',
    syncResourceClassKey: 'rawResponse',
    asyncResourceClassKey: 'asyncRawResponse',
  },
  {
    propertyName: 'with_streaming_response',
    classNameSuffix: 'WithStreamedResponse',
    syncResourceClassKey: 'streamingResponse',
    asyncResourceClassKey: 'asyncStreamingResponse',
  },
];
