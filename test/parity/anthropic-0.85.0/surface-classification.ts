import { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import type { ISurfaceClassificationRule } from '../interfaces/i-surface-classification-rule.js';

/**
 * The rationale table of output parity check 2 for `@anthropic-ai/sdk` 0.85.0 (M3 design §3.1): how
 * each difference between its public surface and the surface stainlex generates from the full
 * derivation (`compile.stainless.yml`) is classed. A difference takes the first rule that matches.
 *
 * @remarks
 * Hand-written reference code is classed phase 2 by rule, not row by row (design §3.1). A difference
 * is classed a config input only where a recorded ruling or the M1 `needsRealConfig` rule says the
 * derived config cannot give it. Everything else that differs is a fix, owned by Task 223, so a
 * difference no rule explains fails the case.
 */
export const surfaceClassificationRules: readonly ISurfaceClassificationRule[] = [
  {
    id: 'hand-written-modules',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'Declared in src/lib, src/helpers, src/tools or src/_vendor: custom code a Stainless SDK repository carries by hand, which stainlex adopts and never writes (design §3.1, P5).',
    owner: 'F37 (phase 2)',
    modulePattern: /^(lib|helpers|tools|_vendor)\//,
  },
  {
    id: 'hand-written-methods',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'messages.stream, messages.parse and beta.messages.toolRunner are custom methods over src/lib (MessageStream, parser, BetaToolRunner); the compile case leaves their tests out for the same reason.',
    owner: 'F37 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.resourceMethod],
    symbolPattern: /^(Anthropic(\.Beta)?\.Messages#|(beta\.)?messages\.)(stream|parse|toolRunner)$/,
  },
  {
    id: 'nonstreaming-timeout',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'The non-streaming timeout check (calculateNonstreamingTimeout and its model table in internal/constants) is called only from custom code in messages.create. UNCONFIRMED that it is custom rather than generated.',
    owner: 'F37 (phase 2)',
    symbolPattern: /(#_?calculateNonstreamingTimeout|^internal\/constants)$/,
  },
  {
    id: 'completions-without-heading',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      'api.md gives client.completions no heading, so the derivation writes no completions resource (OD-51.1); HUMAN_PROMPT and AI_PROMPT are its prompt constants.',
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    symbolPattern:
      /(^|[.#])(Completions?|CompletionCreateParams\w*|completions|static HUMAN_PROMPT|static AI_PROMPT|HUMAN_PROMPT|AI_PROMPT)(\.|#|$)|^completions\.|^resources\/completions$/,
  },
  {
    id: 'auth-headers',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      'The derived config has no auth block, so x-api-key stays an operation parameter and the client has no API key and bearer schemes (OD-59; derivation log). UNCONFIRMED that an auth block also makes apiKey nullable; the key setter type is runtime shape, not this rule.',
    owner: 'Task 222',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberNullable],
    symbolPattern:
      /^(Anthropic|BaseAnthropic|ClientOptions)#(apiKey|authToken|apiKeyAuth|bearerAuth)$|#x-api-key$/,
  },
  {
    id: 'auth-header-params',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      'The only difference is a params argument holding the x-api-key header parameter, which the derived config keeps as an operation parameter for want of an auth block (OD-59).',
    owner: 'Task 222',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^messages\.batches\.retrieve$/,
  },
  {
    id: 'derived-environments',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      'The derived config declares environments from the spec servers (derivation log), so the client takes an environment option the reference has none of. UNCONFIRMED that the real config declares no environments.',
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    symbolPattern: /^ClientOptions#environment$/,
  },
  {
    id: 'api-md-name-without-component',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "An api.md type name no spec component names: only the real config's models give it (the M1 surface cases' needsRealConfig rule).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.export],
    isApiMdNameWithoutComponent: true,
  },
  {
    id: 'pagination-exports',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      "The page classes and their params and response types (Page, TokenPage, PageCursor, PagePromise and each list method's page alias) are not exported, and list params do not extend the page params.",
    owner: 'Task 223',
    symbolPattern:
      /(^|\.)(\w*Page|PagePromise|\w*Page(Cursor)?(Params|Response)|PageCursor)$|^Anthropic(\.Models)?\.ModelListParams$/,
    aspects: [SurfaceDifferenceAspect.export, SurfaceDifferenceAspect.bases],
  },
  {
    id: 'results-hand-written',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'batches.results is custom: the reference retrieves the batch, throws when it has no results_url, and fetches that URL as JSONL (AN src/resources/messages/batches.ts:148-169), so it takes no params and resolves to a plain Promise. UNCONFIRMED that it is hand-written rather than generated; nothing in the spec gives results_url that role.',
    owner: 'F37 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^(beta\.)?messages\.batches\.results$/,
  },
  {
    id: 'response-model-names',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "The method returns a type api.md names DeletedFile, FileMetadata or DeletedMessageBatch, which no spec component names (the spec has FileDeleteResponse, FileMetadataSchema and DeleteMessageBatchResponse), so only the real config's model gives the name (api-md-name-without-component). messages.batches.delete also keeps the x-api-key params argument for want of an auth block (OD-59).",
    owner: 'the real Stainless config (phase 2, stainlex adopt); Task 222 for the params argument',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^(beta\.files\.(delete|retrieveMetadata|upload)|messages\.batches\.delete)$/,
  },
  {
    id: 'error-type-field',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference's error classes carry a readonly type and take it as a fifth constructor argument, typed by Anthropic's shared ErrorType model. The M2a client plan's Global Constraints rule it Anthropic-only content the shared runtime never writes; UNCONFIRMED whether Stainless writes it from config or custom code.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^\w+Error#(type|constructor)$/,
    valuePattern: /^readonly property$|ErrorType/,
  },
  {
    id: 'per-endpoint-base-url',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "RequestOptions#defaultBaseURL and buildURL's third argument serve the reference's per-endpoint servers (with #baseURLOverridden), which the M2a client plan's Global Constraints rule out of the runtime: stainlex has no per-endpoint servers. buildURL's query type is the reference's Record cast, which stainlex reads as object.",
    owner: 'F21 (phase 2)',
    symbolPattern: /(#buildURL|RequestOptions#defaultBaseURL)$/,
  },
  {
    id: 'runtime-typed-forms',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference writes Object and any where the runtime writes object and unknown or a named type: static generate and makeStatusError's error body (Object, and undefined when the body is not JSON), APIPromise#then and #catch's rejection reason (any), getAPIList's page constructor (new (...args: any[])). no-wrapper-object-types and no-explicit-any bind the runtime and AN's any is re-implemented typed (M2a client plan, Global Constraints). requestAPIList takes the same PageConstructor, which the reference spells ConstructorParameters<typeof Pagination.AbstractPage>: structurally equal.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /(#static generate|#makeStatusError|^APIPromise#(then|catch)|#(getAPIList|requestAPIList))$/,
  },
  {
    id: 'runtime-own-members',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "Members the runtime has for its own features: APIPromise's [Symbol.species] (Promise, so the base class's methods never build an APIPromise; M2a task 22 review M4); RequestOptions#__security, how a method selects its credentials under per-endpoint security (F11, ruling M2-Q16); defaultQuery() returning unknown values, because client options sent as query parameters need not be strings (F10, OptionTransportService). The RequestOptions type row differs by __security and defaultBaseURL (see per-endpoint-base-url).",
    owner: 'F21 (phase 2)',
    aspects: [
      SurfaceDifferenceAspect.member,
      SurfaceDifferenceAspect.memberSignatures,
      SurfaceDifferenceAspect.type,
    ],
    symbolPattern:
      /^(APIPromise#static \[Symbol\.species\]|Anthropic\.RequestOptions(#__security)?|\w+#defaultQuery)$/,
  },
  {
    id: 'top-level-file',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference's resources/top-level.ts is empty (export {}). Stainlex writes it only when a client method has types of its own (UNCONFIRMED, D38). When Stainless writes an empty one is UNCONFIRMED: one data point (TypeScript output observed (continued), AN-M3 7).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.file],
    symbolPattern: /^resources\/top-level$/,
  },
  {
    id: 'runtime-files',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A src/ runtime file the published Stainless SDK has and the generated SDK lacks (F21 acceptance 3, the same src/ layout).',
    owner: 'Task 223',
    aspects: [SurfaceDifferenceAspect.file],
    symbolPattern: /^(internal\/|resources\/top-level$)/,
  },
  {
    id: 'runtime-shape',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'The client and runtime files (client, core, internal) differ from the published Stainless 0.85.0 shape that SDK runtime files follow (repo CLAUDE.md), where no earlier rule explains why: after Task 223b, the API key setter (ApiKeySetter, ClientOptions#apiKey).',
    owner: 'Task 223',
    modulePattern: /^(client|core\/|internal\/)/,
  },
  {
    id: 'list-methods',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A list method returns APIPromise of the raw list response rather than PagePromise of the page, though compile.stainless.yml declares the pagination scheme.',
    owner: 'Task 223',
    valuePattern: /PagePromise</,
  },
  {
    id: 'resource-method-signatures',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A resource method names its params or response types differently (a numbered duplicate such as Params2, a *Response name for a type the reference names otherwise), or its streaming overload yields the message rather than the stream event (the v1 naming gap, F7, phase 1 plan §9).',
    owner: 'Task 223',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
  },
  {
    id: 'resource-type-naming',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A resource type is named or nested differently: inline union variants and params members become namespaced types (ContentBlock.ResponseTextBlock, MessageCreateParams.Message), request shapes take a *Param name, and a type the reference names once is repeated per use (the v1 naming gap, F7, phase 1 plan §9; measured here).',
    owner: 'Task 223',
    modulePattern: /^resources\//,
  },
];
