import type Anthropic from '@anthropic-ai/sdk';

import { Milestone } from '../enums/milestone.enum.js';
import { ParityCaseKind } from '../enums/parity-case-kind.enum.js';
import { SurfaceCheck } from '../enums/surface-check.enum.js';
import { WireAspect } from '../enums/wire-aspect.enum.js';
import type { IBuildCase } from '../interfaces/i-build-case.js';
import type { ICompileCase } from '../interfaces/i-compile-case.js';
import type { IDownloadedFile } from '../interfaces/i-downloaded-file.js';
import type { IGeneratedClient } from '../interfaces/i-generated-client.js';
import type { IGeneratedFilesResource } from '../interfaces/i-generated-files-resource.js';
import type { IGeneratedMessageBatchesResource } from '../interfaces/i-generated-message-batches-resource.js';
import type { IGeneratedMessagesResource } from '../interfaces/i-generated-messages-resource.js';
import type { IGeneratedRequestOptions } from '../interfaces/i-generated-request-options.js';
import type { IInjectedResponse } from '../interfaces/i-injected-response.js';
import type { IMessageCreateBody } from '../interfaces/i-message-create-body.js';
import type { IPlannedCase } from '../interfaces/i-planned-case.js';
import type { IRefuseCase } from '../interfaces/i-refuse-case.js';
import type { ISurfaceCase } from '../interfaces/i-surface-case.js';
import type { ISurfaceDiffCase } from '../interfaces/i-surface-diff-case.js';
import type { ISurfaceExpectation } from '../interfaces/i-surface-expectation.js';
import type { IWireCase } from '../interfaces/i-wire-case.js';
import type { ParityCase } from '../parity-case.js';
import { perRequestHeaderName } from '../wire-comparison.js';
import { surfaceClassificationRules } from './surface-classification.js';

/** A model id the spec's examples use. Prism answers with the static example whatever the id. */
const modelId = 'claude-opus-4-6';

/** The smallest valid conversation. */
const helloBody: IMessageCreateBody = {
  model: modelId,
  max_tokens: 16,
  messages: [{ role: 'user', content: 'Hello' }],
};

/** A per-request time limit far below the injected slow answer, so every attempt times out. */
const shortTimeoutMs = 300;

/** How long a slow answer takes: well beyond the short time limit and the abort. */
const slowAnswerMs = 2_000;

/** When the abort case aborts, before the slow answer. */
const abortAfterMs = 100;

/** The fields every wire case shares unless it says otherwise. */
const wireDefaults: Pick<
  IWireCase,
  'kind' | 'needsRealConfig' | 'injectedResponses' | 'clientSetup'
> = {
  kind: ParityCaseKind.wire,
  needsRealConfig: false,
  injectedResponses: [],
  clientSetup: { maxRetries: null, isFromEnvironment: false, isBaseUrlUnreachable: false },
};

/**
 * Builds an injected API error, in the body shape the Anthropic API uses.
 *
 * @param status - the HTTP status.
 * @param errorType - the API's error type, for example `rate_limit_error`.
 * @param headers - extra response headers, such as `retry-after`.
 * @returns the injected response.
 */
function errorResponse(
  status: number,
  errorType: string,
  headers: Readonly<Record<string, string>> = {},
): IInjectedResponse {
  return {
    status,
    headers,
    body: JSON.stringify({ type: 'error', error: { type: errorType, message: errorType } }),
    delayMs: 0,
  };
}

/**
 * Builds a successful answer that arrives too late.
 *
 * @returns the injected response.
 */
function slowResponse(): IInjectedResponse {
  return { status: 200, headers: {}, body: '{}', delayMs: slowAnswerMs };
}

/**
 * Builds both SDKs' `models.retrieve` call with the same per-request options. Both SDKs take `(id, params, options)` since F19 header
 * parameters, so the case passes empty params before the options.
 *
 * @param buildOptions - builds the options afresh for each call, so each gets its own abort signal.
 * @returns the two calls.
 */
function retrieveCalls(
  buildOptions: () => IGeneratedRequestOptions = () => ({}),
): Pick<IWireCase, 'callReal' | 'callGenerated'> {
  return {
    callReal: (client: Anthropic) => client.models.retrieve(modelId, {}, buildOptions()),
    callGenerated: (client: IGeneratedClient) =>
      client.models.retrieve(modelId, {}, buildOptions()),
  };
}

/**
 * Returns the generated SDK's `messages` resource.
 *
 * @param client - the generated client.
 * @returns the resource.
 * @throws Error while the build does not write it (before M1).
 */
function requireMessages(client: IGeneratedClient): IGeneratedMessagesResource {
  if (client.messages === undefined) {
    throw new Error('The generated SDK has no messages resource yet.');
  }
  return client.messages;
}

/** M0 wire cases: `models.retrieve` and `models.list` (parity gate plan §5). */
const m0WireCases: readonly IWireCase[] = [
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.request',
    dueAt: Milestone.m0,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
  },
  {
    ...wireDefaults,
    id: 'wire.models.list.request',
    dueAt: Milestone.m0,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error],
    callReal: (client) => client.models.list(),
    callGenerated: (client) => client.models.list(),
  },
  {
    ...wireDefaults,
    id: 'wire.models.list.query',
    dueAt: Milestone.m0,
    aspects: [WireAspect.request, WireAspect.error],
    callReal: (client) => client.models.list({ limit: 2, after_id: 'model_after' }),
    callGenerated: (client) => client.models.list({ limit: 2, after_id: 'model_after' }),
  },
  ...[
    { status: 400, errorType: 'invalid_request_error' },
    { status: 404, errorType: 'not_found_error' },
    { status: 422, errorType: 'invalid_request_error' },
  ].map(({ status, errorType }): IWireCase => ({
    ...wireDefaults,
    ...retrieveCalls(),
    id: `wire.models.retrieve.error-${String(status)}`,
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [errorResponse(status, errorType)],
  })),
  ...[
    { status: 500, errorType: 'api_error' },
    { status: 529, errorType: 'overloaded_error' },
  ].map(({ status, errorType }): IWireCase => ({
    ...wireDefaults,
    ...retrieveCalls(),
    id: `wire.models.retrieve.error-${String(status)}-retries-exhausted`,
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [1, 2, 3].map(() => errorResponse(status, errorType)),
  })),
  {
    ...wireDefaults,
    ...retrieveCalls(),
    // A 429 (sent with Retry-After) is retried once and the retry's result returned. The wait itself
    // is never compared: backoff and Retry-After handling are timing.
    id: 'wire.models.retrieve.retry-429-then-success',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error, WireAspect.result],
    injectedResponses: [errorResponse(429, 'rate_limit_error', { 'retry-after': '1' })],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.x-should-retry-false',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [errorResponse(500, 'api_error', { 'x-should-retry': 'false' })],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.x-should-retry-true',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error, WireAspect.result],
    injectedResponses: [errorResponse(400, 'invalid_request_error', { 'x-should-retry': 'true' })],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.max-retries-client-option',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [errorResponse(500, 'api_error')],
    clientSetup: { ...wireDefaults.clientSetup, maxRetries: 0 },
  },
  {
    ...wireDefaults,
    ...retrieveCalls(() => ({ maxRetries: 1 })),
    id: 'wire.models.retrieve.max-retries-per-request',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [
      errorResponse(529, 'overloaded_error'),
      errorResponse(529, 'overloaded_error'),
    ],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(() => ({ timeout: shortTimeoutMs })),
    id: 'wire.models.retrieve.timeout-per-request',
    dueAt: Milestone.m0,
    aspects: [WireAspect.attempts, WireAspect.error],
    injectedResponses: [slowResponse(), slowResponse(), slowResponse()],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.connection-error',
    dueAt: Milestone.m0,
    aspects: [WireAspect.error],
    clientSetup: { ...wireDefaults.clientSetup, maxRetries: 0, isBaseUrlUnreachable: true },
  },
  {
    ...wireDefaults,
    ...retrieveCalls(() => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), abortAfterMs);
      return { signal: controller.signal };
    }),
    id: 'wire.models.retrieve.abort',
    dueAt: Milestone.m0,
    aspects: [WireAspect.error],
    injectedResponses: [slowResponse()],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(() => ({ headers: { [perRequestHeaderName]: 'per-request' } })),
    id: 'wire.models.retrieve.per-request-header',
    dueAt: Milestone.m0,
    aspects: [WireAspect.request, WireAspect.perRequestHeader],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.api-key-and-base-url-from-env',
    dueAt: Milestone.m0,
    aspects: [WireAspect.request, WireAspect.error, WireAspect.result],
    clientSetup: { ...wireDefaults.clientSetup, isFromEnvironment: true },
  },
];

/**
 * M0 refusals: what M0 cannot write must be refused with a named failure or diagnostic, never written
 * as code that compiles and cannot work (D26, parity gate plan §5). Each builds the adapted spec with
 * a one-method `resources` block. Since M1a (design §3C) an unwritable shape is the located
 * diagnostic `Unsupported/NotYetWritten`, raised at the SDK-model stage, rather than the
 * `unwritableSdkModel` exception.
 *
 * @remarks
 * Every M0 refusal has been retired for the wire case of its feature. The multipart and binary
 * refusals went at M2b (2026-11-07, task 69), when F15's writer lifted them. The JSON Lines and
 * streaming refusals (`refuse.jsonl-response`, `refuse.streaming-config`) went at M2b (2026-11-07,
 * task 73), when F14's writer lifted them: `wire.messages.batches.results.jsonl` and
 * `wire.messages.create.streaming` replace them. The list stays for the refusals later milestones add.
 */
const m0RefuseCases: readonly IRefuseCase[] = [];

/** The adapted build of the derived config passes its own generated tests against Prism. */
const m0BuildCase: IBuildCase = {
  id: 'build.adapted-passes-own-tests',
  kind: ParityCaseKind.build,
  dueAt: Milestone.m0,
  needsRealConfig: false,
};

/** M1–M3 wire cases that can already be written: they run today, as expected failures. */
const laterWireCases: readonly IWireCase[] = [
  {
    ...wireDefaults,
    id: 'wire.messages.create.request',
    dueAt: Milestone.m1,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    callReal: (client) => client.messages.create({ ...helloBody, max_tokens: 16 }),
    callGenerated: (client) => requireMessages(client).create(helloBody),
  },
  {
    ...wireDefaults,
    id: 'wire.messages.count-tokens.request',
    dueAt: Milestone.m1,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    callReal: (client) =>
      client.messages.countTokens({ model: modelId, messages: helloBody.messages }),
    callGenerated: (client) =>
      requireMessages(client).countTokens({ model: modelId, messages: helloBody.messages }),
  },
  {
    ...wireDefaults,
    id: 'wire.messages.create.invalid-body-error',
    dueAt: Milestone.m1,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error],
    callReal: (client) => client.messages.create({ ...helloBody, max_tokens: 0 }),
    callGenerated: (client) => requireMessages(client).create({ ...helloBody, max_tokens: 0 }),
  },
  {
    ...wireDefaults,
    id: 'wire.messages.batches.retrieve.nested-resource',
    dueAt: Milestone.m1,
    aspects: [WireAspect.request, WireAspect.error, WireAspect.result],
    callReal: (client) => client.messages.batches.retrieve('msgbatch_parity'),
    callGenerated: (client): Promise<unknown> => {
      const { batches } = requireMessages(client);
      if (batches === undefined) {
        throw new Error('The generated SDK has no messages.batches resource yet.');
      }
      return batches.retrieve('msgbatch_parity');
    },
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.stainless-headers',
    dueAt: Milestone.m2a,
    aspects: [WireAspect.stainlessHeaders],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.user-agent',
    dueAt: Milestone.m2a,
    aspects: [WireAspect.userAgent],
  },
  {
    ...wireDefaults,
    id: 'wire.models.list.page-result',
    dueAt: Milestone.m2,
    aspects: [WireAspect.result],
    callReal: (client) => client.models.list(),
    callGenerated: (client) => client.models.list(),
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.auth-headers',
    dueAt: Milestone.m2,
    needsRealConfig: true,
    aspects: [WireAspect.authHeaders],
  },
  {
    ...wireDefaults,
    ...retrieveCalls(),
    id: 'wire.models.retrieve.api-headers',
    dueAt: Milestone.m2,
    needsRealConfig: true,
    aspects: [WireAspect.apiHeaders],
  },
  {
    ...wireDefaults,
    id: 'wire.models.retrieve.raw-response',
    dueAt: Milestone.m2a,
    aspects: [WireAspect.result],
    callReal: async (client): Promise<unknown> => {
      const { response, data } = await client.models.retrieve(modelId, {}).withResponse();
      return { status: response.status, data };
    },
    callGenerated: async (client): Promise<unknown> => {
      const { response, data } = await client.models.retrieve(modelId, {}).withResponse();
      return { status: response.status, data };
    },
  },
  {
    ...wireDefaults,
    id: 'wire.models.retrieve.request-id',
    dueAt: Milestone.m2a,
    // The real SDK reads `request-id`; the generated SDK reads `x-request-id` (M2-Q15, UNCONFIRMED), so
    // this compares only once the real config names the header.
    needsRealConfig: true,
    aspects: [WireAspect.result],
    callReal: async (client): Promise<unknown> => {
      const { request_id: requestId } = await client.models.retrieve(modelId, {}).withResponse();
      return { request_id: requestId };
    },
    callGenerated: async (client): Promise<unknown> => {
      const { request_id: requestId } = await client.models.retrieve(modelId, {}).withResponse();
      return { request_id: requestId };
    },
  },
];

/** The file both SDKs upload: a standard `File` with its own type, which each `Uploadable` takes. */
function uploadedFile(): File {
  return new File(['# my file contents'], 'README.md', { type: 'text/plain' });
}

/** The bytes the download case serves, with a binary media type no SDK parses. */
const downloadResponse: IInjectedResponse = {
  status: 200,
  headers: { 'content-type': 'application/octet-stream' },
  body: 'parity file bytes',
  delayMs: 0,
};

/**
 * Reads what the download cases compare of a `Response`: its status, media type and text.
 *
 * @param response - the unread `Response` an SDK resolved to.
 * @returns the parts compared.
 */
async function readDownload(response: Response): Promise<IDownloadedFile> {
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    text: await response.text(),
  };
}

/**
 * Returns the generated SDK's `beta.files` resource.
 *
 * @param client - the generated client.
 * @returns the resource.
 * @throws Error while the build does not write it (before M2b).
 */
function requireBetaFiles(client: IGeneratedClient): IGeneratedFilesResource {
  const files = client.beta?.files;
  if (files === undefined) {
    throw new Error('The generated SDK has no beta.files resource yet.');
  }
  return files;
}

/**
 * M2b wire cases (task 69, assumption 6): a multipart upload, compared as parsed parts, and a binary
 * download, compared as status, media type and text. Each replaces the `refuse.*` case of the same
 * feature.
 */
const m2bWireCases: readonly IWireCase[] = [
  {
    ...wireDefaults,
    id: 'wire.beta.files.upload.multipart',
    dueAt: Milestone.m2b,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    callReal: (client) => client.beta.files.upload({ file: uploadedFile() }),
    callGenerated: (client) => requireBetaFiles(client).upload({ file: uploadedFile() }),
  },
  {
    ...wireDefaults,
    id: 'wire.beta.files.download.binary',
    dueAt: Milestone.m2b,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    injectedResponses: [downloadResponse],
    callReal: async (client) => readDownload(await client.beta.files.download('file_parity')),
    callGenerated: async (client) =>
      readDownload(await requireBetaFiles(client).download('file_parity')),
  },
];

/** The batch whose results the JSON Lines case downloads. */
const batchId = 'msgbatch_parity';

/**
 * The event stream both SDKs read: two events the reference SDK yields (its `Stream` keeps only
 * named message and content-block events), as the API sends them. Prism cannot serve it: the spec
 * gives `POST /v1/messages` no `text/event-stream` response.
 */
const eventStreamResponse: IInjectedResponse = {
  status: 200,
  headers: { 'content-type': 'text/event-stream' },
  body: [
    'event: message_start',
    'data: {"type":"message_start","message":{"id":"msg_parity","type":"message","role":"assistant","content":[]}}',
    '',
    'event: message_stop',
    'data: {"type":"message_stop"}',
    '',
    '',
  ].join('\n'),
  delayMs: 0,
};

/** The JSON Lines body both SDKs read: two results, one per line, with no blank line. */
const jsonLinesResponse: IInjectedResponse = {
  status: 200,
  headers: { 'content-type': 'application/x-jsonl' },
  body: [
    '{"custom_id":"first","result":{"type":"succeeded"}}',
    '{"custom_id":"second","result":{"type":"canceled"}}',
    '',
  ].join('\n'),
  delayMs: 0,
};

/**
 * Whether a value can be read with `for await`.
 *
 * @param value - what an SDK resolved to.
 * @returns `true` for an async iterable, such as a `Stream` or a `JSONLDecoder`.
 */
function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return typeof value === 'object' && value !== null && Symbol.asyncIterator in value;
}

/**
 * Reads every item a stream gives, so the result aspect compares items, not stream objects.
 *
 * @param stream - what an SDK resolved to.
 * @returns the items, in order.
 * @throws Error when the SDK did not resolve to a stream.
 */
async function collectItems(stream: unknown): Promise<unknown[]> {
  if (!isAsyncIterable(stream)) {
    throw new Error('The SDK did not resolve to a stream.');
  }
  const items: unknown[] = [];
  for await (const item of stream) {
    items.push(item);
  }
  return items;
}

/**
 * Returns the generated SDK's `messages.batches` resource.
 *
 * @param client - the generated client.
 * @returns the resource.
 * @throws Error while the build does not write it.
 */
function requireBatches(client: IGeneratedClient): IGeneratedMessageBatchesResource {
  const batches = requireMessages(client).batches;
  if (batches === undefined) {
    throw new Error('The generated SDK has no messages.batches resource yet.');
  }
  return batches;
}

/**
 * M2b wire cases (task 73): a dual-mode `messages.create` streamed as server-sent events, and the
 * JSON Lines download of `messages.batches.results`, each read to its items. Each replaces the
 * `refuse.*` case of its feature.
 *
 * @remarks
 * The reference SDK's `messages.batches.results` is custom code: it retrieves the batch and
 * downloads its `results_url`, which the generated method cannot know. The real call therefore uses
 * the reference client's own `get` with the options its generated JSON Lines methods send (AN-M2b 9),
 * and reads the lines itself; the request compared is the download.
 */
const m2bStreamingCases: readonly IWireCase[] = [
  {
    ...wireDefaults,
    id: 'wire.messages.create.streaming',
    dueAt: Milestone.m2b,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    injectedResponses: [eventStreamResponse],
    callReal: async (client) =>
      collectItems(await client.messages.create({ ...helloBody, max_tokens: 16, stream: true })),
    callGenerated: async (client) =>
      collectItems(await requireMessages(client).create({ ...helloBody, stream: true })),
  },
  {
    ...wireDefaults,
    id: 'wire.messages.batches.results.jsonl',
    dueAt: Milestone.m2b,
    aspects: [WireAspect.request, WireAspect.attempts, WireAspect.error, WireAspect.result],
    injectedResponses: [jsonLinesResponse],
    callReal: async (client): Promise<unknown> => {
      const response = await client.get<Response>(`/v1/messages/batches/${batchId}/results`, {
        headers: { Accept: 'application/binary' },
        __binaryResponse: true,
      });
      const lines = (await response.text()).split('\n').filter((line) => line !== '');
      return lines.map((line): unknown => JSON.parse(line));
    },
    callGenerated: async (client) => collectItems(await requireBatches(client).results(batchId)),
  },
];

/** The `api.md` headings the M1 derived config builds (derivation log, M1 row). */
const m1ApiMdHeadings: readonly string[] = ['Messages', 'Messages > Batches', 'Models'];

/**
 * What the M1 headings yield from the pinned `api.md` and spec (derivation log, M1 row): 56 names a
 * spec component names, 124 that none does, and the four checked names with a run of capitals.
 */
const m1SurfaceExpectation: ISurfaceExpectation = {
  checkedNameCount: 56,
  excludedNameCount: 124,
  initialismNames: ['Base64PDFSource', 'JSONOutputFormat', 'URLImageSource', 'URLPDFSource'],
};

/**
 * M1 surface cases: the generated SDK exports the `api.md` type names of the resources the derived
 * config builds, with Stainless's casing (parity gate plan §5, M1; proof plan Review Focus 1 and 2).
 */
const m1SurfaceCases: readonly ISurfaceCase[] = [
  {
    id: 'surface.api-md-type-names',
    kind: ParityCaseKind.surface,
    dueAt: Milestone.m1,
    needsRealConfig: false,
    check: SurfaceCheck.apiMdTypeNames,
    headings: m1ApiMdHeadings,
    expected: m1SurfaceExpectation,
  },
  {
    id: 'surface.acronym-casing',
    kind: ParityCaseKind.surface,
    dueAt: Milestone.m1,
    needsRealConfig: false,
    check: SurfaceCheck.acronymCasing,
    headings: m1ApiMdHeadings,
    expected: m1SurfaceExpectation,
  },
];

/**
 * The compile case (parity gate plan §5, M2; TS-1; M2c task 101): the real SDK's own
 * `tests/api-resources`, pinned at tag `sdk-v0.85.0`, compiled against an SDK built from the full
 * derivation (`compile.stainless.yml`). M2c task 135 brought it to zero errors, so it is due at M2c
 * and must pass. Three files are left out by name: the two stream tests, which test hand-written `src/lib`
 * helpers (F37), and `completions.test.ts`, whose `client.completions` has no `api.md` heading, so the
 * derivation writes no such resource (OD-51.1).
 */
export const compileCase: ICompileCase = {
  id: 'compile.real-api-resources-tests',
  kind: ParityCaseKind.compile,
  dueAt: Milestone.m2c,
  needsRealConfig: false,
  config: 'compile.stainless.yml',
  excludedFiles: ['MessageStream.test.ts', 'BetaMessageStream.test.ts', 'completions.test.ts'],
};

/**
 * Output parity check 2 (M3 design §3.1; parity gate plan, planned since M0): the public surface of
 * `@anthropic-ai/sdk` 0.85.0 against the SDK built from the full derivation, each difference classed
 * by `surface-classification.ts`. Two cases read one measurement.
 *
 * - `surface.check-2-classed-list`, due now: no difference is unclassed and the classed list equals
 *   the committed `surface-differences.json`, so CI guards the list from M2 on, on every OS.
 * - `surface.check-2-diff`, due at M3: no *fix* row remains and F21 acceptance 3's checklist holds.
 *   Until then it may fail only with `SurfaceFixRowsRemainException`.
 */
const surfaceDiffCases: readonly ISurfaceDiffCase[] = [
  {
    id: 'surface.check-2-classed-list',
    kind: ParityCaseKind.surface,
    dueAt: Milestone.m2,
    needsRealConfig: false,
    check: SurfaceCheck.publicSurfaceDiff,
    config: 'compile.stainless.yml',
    referencePackage: '@anthropic-ai/sdk',
    rules: surfaceClassificationRules,
    differencesFile: 'surface-differences.json',
  },
  {
    id: 'surface.check-2-diff',
    kind: ParityCaseKind.surface,
    dueAt: Milestone.m3,
    needsRealConfig: false,
    check: SurfaceCheck.publicSurfaceParity,
    config: 'compile.stainless.yml',
    referencePackage: '@anthropic-ai/sdk',
    rules: surfaceClassificationRules,
    differencesFile: 'surface-differences.json',
  },
];

/**
 * Later cases whose check cannot be written yet. Each always fails, and is replaced by a real case
 * when its milestone builds what it names.
 */
const plannedCases: readonly IPlannedCase[] = [
  {
    id: 'wire.all-33-methods',
    kind: ParityCaseKind.wire,
    dueAt: Milestone.m3,
    needsRealConfig: false,
    plannedWork: 'a wire case for each of the 33 methods in api.md, with the full derived config',
  },
];

/**
 * Every case for `@anthropic-ai/sdk` 0.85.0: the manifest (parity gate plan §3 and §5).
 *
 * @remarks
 * Ids are stable. When a refusal becomes a wire case (at M2b or later), the refusal is removed and
 * the planned wire case named in it gets its check.
 */
export const parityCases: readonly ParityCase[] = [
  ...m0WireCases,
  ...m0RefuseCases,
  m0BuildCase,
  ...laterWireCases,
  ...m2bWireCases,
  ...m2bStreamingCases,
  ...m1SurfaceCases,
  compileCase,
  ...surfaceDiffCases,
  ...plannedCases,
];
