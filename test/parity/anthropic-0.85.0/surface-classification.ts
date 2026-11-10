import { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';
import type { ISurfaceClassificationRule } from '../interfaces/i-surface-classification-rule.js';
import type { ISurfaceTextRewrite } from '../interfaces/i-surface-text-rewrite.js';

/** The reference reads a name another declaration shares by its namespace path (`Anthropic.Messages.X`). */
const pathReading: ISurfaceTextRewrite = {
  pattern: /\bAnthropic\.(?:[A-Z]\w*\.)*/g,
  replacement: '',
};

/** D38's SDK-wide name set numbers Beta's method types (`ModelListParams2`, OM-12). */
const numberedNames: ISurfaceTextRewrite = {
  pattern: /\b([A-Z]\w+?(?:Params|Response))\d+(?=NonStreaming\b|Streaming\b|Base\b|\b)/g,
  replacement: '$1',
};

/** No stream event model can be derived: the reference streams `RawMessageStreamEvent` (Task 223b). */
const streamEventModel: ISurfaceTextRewrite = {
  pattern: /Stream<(Beta)?RawMessageStreamEvent>/g,
  replacement: 'Stream<$1Message>',
};

/**
 * The response names only the real config's models give (`response-model-names`), read as the
 * inferred names the derived config leaves: each pair was measured on 2026-11-10 (Task 223d).
 */
const configResponseNames: readonly ISurfaceTextRewrite[] = [
  { pattern: /\b(Beta)?MessageTokensCount\b/g, replacement: 'MessageCountTokensResponse' },
  { pattern: /\b(Beta)?DeletedMessageBatch\b/g, replacement: 'BatchDeleteResponse' },
  { pattern: /\bDeletedFile\b/g, replacement: 'FileDeleteResponse' },
  { pattern: /\bFile(RetrieveMetadata|Upload)Response\b/g, replacement: 'FileMetadata' },
  {
    pattern: /\bPage<(?:Anthropic\.(?:[A-Z]\w*\.)*?)?FileListResponse\.Data>/g,
    replacement: 'FileMetadataPage',
  },
  {
    pattern: /\b(?:Anthropic\.(?:[A-Z]\w*\.)*?)?FileListResponse\.Data\b/g,
    replacement: 'FileMetadata',
  },
];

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
    id: 'list-method-unpaged',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A method the reference pages (it returns PagePromise) is not paged on the generated side. Checked before every other rule, so no naming or config rule can absorb a list method that stopped paging (Task 223d fix round).',
    owner: 'Task 223',
    aspects: [SurfaceDifferenceAspect.memberSignatures, SurfaceDifferenceAspect.resourceSignatures],
    valuePattern: /PagePromise</,
    generatedValuePattern: /^(?![\s\S]*PagePromise<)/,
  },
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
      'The client auth surface the derived config cannot give. Task 222 added the API key auth block (x-api-key is client-managed and the client sends it), but not authToken and bearerAuth: api.md does not name them and the spec has no bearer scheme (derivation log, "Not derived: authToken"). UNCONFIRMED that the real auth block also makes apiKey nullable; the key setter type is api-key-setter, not this rule.',
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberNullable],
    symbolPattern:
      /^(Anthropic|BaseAnthropic|ClientOptions)#(apiKey|authToken|apiKeyAuth|bearerAuth)$|#x-api-key$/,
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
    id: 'batch-params-type-reuse',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "A batch request's params ($ref CreateMessageParamsWithoutStream, a component the derived config declares no model for) are written as an inline copy under BatchCreateParams.Request.Params, where the reference reuses the method's own params type, MessageCreateParamsNonStreaming. No source says when Stainless writes a schema as another method's params type, so no rule is built: a naming pattern that is not cheap, re-owned with the measurement (rulings OM-10, OM-13). Non-beta only: Beta's reference nests its own Request.Params, so the Beta rows are the numbered names' (OM-12). UNCONFIRMED; measured on 2026-11-10 (Task 223d).",
    owner: 'F7 (phase 2)',
    alternatives: [
      {
        aspects: [SurfaceDifferenceAspect.kinds],
        side: SurfaceDifferenceSide.both,
        symbolPattern: /^Anthropic\.Messages\.(Batches\.)?BatchCreateParams\.Request$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.memberType],
        side: SurfaceDifferenceSide.both,
        symbolPattern: /^Anthropic\.Messages\.(Batches\.)?BatchCreateParams\.Request#params$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern:
          /^Anthropic\.Messages\.(Batches\.)?BatchCreateParams\.Request\.Params(\.\w+)*$/,
      },
    ],
  },
  {
    id: 'method-name-scope-types',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "A generated-only export under a numbered params or response type (MessageCreateParams2, MessageCountTokensParams2, BatchCreateParams2, ModelListParams2 and the types nested in them): MethodTypeNamingService claims every inferred name in one SDK-wide set (D38), so Beta's method types are numbered and no type nested in them has a reference twin (ruling OM-12). The nested names also carry the undeclared-component cause (ruling OM-11); both are re-owned. measured on 2026-11-10 (Task 223d).",
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.generatedOnly,
    symbolPattern:
      /^Anthropic\.Beta\.(\w+\.)*\w+(Params|Response)\d+(NonStreaming|Streaming)?(\.\w+)*$/,
  },
  {
    id: 'method-name-scope-twins',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "A reference-only Beta method type whose generated twin carries a numbered name (Beta.MessageCreateParams against Beta.MessageCreateParams2, Beta.ModelListParams against ModelListParams2): the D38 SDK-wide name scope (ruling OM-12). Each row's numbered twin was found in the generated exports, measured on 2026-11-10 (Task 223d).",
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.referenceOnly,
    hasNumberedTwin: true,
    symbolPattern:
      /^Anthropic\.Beta\.(Messages\.)?(MessageCreateParams(\.MessageCreateParams(Non)?Streaming)?|MessageCreateParams(Non)?Streaming|MessageCountTokensParams)$|^Anthropic\.Beta\.(Models\.)?Model(List|Retrieve)Params$|^Anthropic\.Beta\.Messages\.(Batches\.)?Batch(Create|List)Params(\.Request(\.Params)?)?$/,
  },
  {
    id: 'paginated-response-naming',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "A paginated method's inferred response name: the generated SDK declares the raw list body (ModelListResponse, BatchListResponse, FileListResponse) and nests an inline item under it (SkillListResponse.Data), where the reference declares no list body and gives the inferred item the response name (SkillListResponse, with the page alias SkillListResponsesPageCursor; AN src/resources/beta/skills/skills.ts, models.ts). The page alias of a declared-model item is evidenced (AN-T54-1); the inferred-item form and the omitted list body are not recorded, and building them moves every paginated SDK's names: a naming pattern that is not cheap, re-owned with the measurement (rulings OM-10, OM-13); the strongest phase 2 candidate (OM-13). UNCONFIRMED; measured on 2026-11-10 (Task 223d).",
    owner: 'F7 (phase 2)',
    alternatives: [
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern:
          /^Anthropic\.((Models\.)?ModelListResponse|Messages\.(Batches\.)?BatchListResponse|Beta\.(Files\.)?FileListResponse|Beta\.(Skills\.)?SkillListResponse\.Data|Beta\.Skills\.(Versions\.)?VersionListResponse\.Data)$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.referenceOnly,
        symbolPattern:
          /^Anthropic\.Beta\.((Skills\.)?SkillListResponsesPageCursor|Skills\.(Versions\.)?VersionListResponsesPageCursor)$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.kinds],
        side: SurfaceDifferenceSide.both,
        symbolPattern:
          /^Anthropic\.Beta\.((Skills\.)?SkillListResponse|Skills\.(Versions\.)?VersionListResponse)$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.member],
        side: SurfaceDifferenceSide.referenceOnly,
        symbolPattern:
          /^Anthropic\.Beta\.((Skills\.)?SkillListResponse#(created_at|display_title|id|latest_version|source|type|updated_at)|Skills\.(Versions\.)?VersionListResponse#(created_at|description|directory|id|name|skill_id|type|version))$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.member],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern:
          /^Anthropic\.Beta\.((Skills\.)?SkillListResponse|Skills\.(Versions\.)?VersionListResponse)#(data|has_more|next_page)$/,
      },
      {
        aspects: [
          SurfaceDifferenceAspect.memberSignatures,
          SurfaceDifferenceAspect.resourceSignatures,
        ],
        side: SurfaceDifferenceSide.both,
        symbolPattern:
          /^(Anthropic\.Beta\.Skills(\.Versions)?#list|beta\.skills(\.versions)?\.list)$/,
        causeRewrites: [
          {
            pattern: /\bPageCursor<(?:Anthropic\.(?:[A-Z]\w*\.)*?)?(\w+)\.Data>/g,
            replacement: '$1sPageCursor',
          },
          { pattern: /\b(?:Anthropic\.(?:[A-Z]\w*\.)*?)?(\w+)\.Data\b/g, replacement: '$1' },
          pathReading,
        ],
      },
    ],
  },
  {
    id: 'response-model-name-uses',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "A use of a response type api.md names DeletedFile, FileMetadata or DeletedMessageBatch, which no spec component names (see response-model-names): the generated SDK declares the inferred FileDeleteResponse, FileRetrieveMetadataResponse, FileUploadResponse or BatchDeleteResponse, or an inline list item (FileListResponse.Data), where the real config's model gives the name, and with it the page alias FileMetadataPage (AN-T54-1). measured on 2026-11-10 (Task 223d).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    alternatives: [
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern:
          /^Anthropic\.(Beta\.(Files\.)?(File(Delete|RetrieveMetadata|Upload)Response|FileListResponse\.Data)|Messages\.(Batches\.)?BatchDeleteResponse)$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.referenceOnly,
        symbolPattern: /^Anthropic\.Beta\.(Files\.)?FileMetadataPage$/,
      },
      {
        aspects: [
          SurfaceDifferenceAspect.memberSignatures,
          SurfaceDifferenceAspect.resourceSignatures,
        ],
        side: SurfaceDifferenceSide.both,
        symbolPattern:
          /^(Anthropic\.(Beta\.Files#(delete|retrieveMetadata|upload|list)|Messages\.Batches#delete)|beta\.files\.list)$/,
        causeRewrites: [...configResponseNames, pathReading],
      },
    ],
  },
  {
    id: 'api-md-name-uses',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "A type that uses a name only the real config gives: MessageBatchResult and BetaMessageBatchResult (api.md unions no spec component names); BetaRawMessageDeltaEvent (an api.md name without a component, so neither its Delta nor the reference's path reading of MessageDeltaEvent.Delta, which Beta's second Delta forces, appears); and BetaContextManagementResponse, which the derived config maps by name to the same-named component (the count-tokens shape, title ContextManagementResponse) where the reference uses BetaResponseContextManagement, so BetaMessage.context_management is inlined (derivation log, models rule; ruling OM-11). measured on 2026-11-10 (Task 223d).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    alternatives: [
      {
        aspects: [SurfaceDifferenceAspect.kinds],
        side: SurfaceDifferenceSide.both,
        symbolPattern: /^Anthropic\.Beta\.BetaMessage$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.memberType],
        side: SurfaceDifferenceSide.both,
        symbolPattern:
          /^Anthropic\.(Beta\.BetaMessage#context_management|(Beta\.)?Messages\.Batches\.(Beta)?MessageBatchIndividualResponse#result|MessageDeltaEvent#delta)$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern: /^Anthropic\.Beta\.BetaMessage\.ContextManagement(\.\w+)*$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.referenceOnly,
        symbolPattern: /^Anthropic\.Beta\.BetaRawMessageDeltaEvent\.Delta$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.member],
        side: SurfaceDifferenceSide.referenceOnly,
        symbolPattern: /^Anthropic\.Beta\.BetaContextManagementResponse#applied_edits$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.member],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern: /^Anthropic\.Beta\.BetaContextManagementResponse#original_input_tokens$/,
      },
    ],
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
    id: 'method-name-scope',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The generated method's params or response type carries a numbered name (BatchCreateParams2, ModelRetrieveParams2): MethodTypeNamingService claims every inferred name in one SDK-wide set (D38), where the reference scopes names per top-level resource (Anthropic.Beta.Messages.BatchCreateParams beside Anthropic.Messages.BatchCreateParams). Changing the scope alters D38 and Name/Collision for every SDK, so it gets its own design (ruling OM-12). Matched on the generated text, and only when nothing but the numbered names, the reference's path reading, the stream event model and the config-named responses differ (Task 223d fix round).",
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures, SurfaceDifferenceAspect.memberSignatures],
    generatedValuePattern: /(Params|Response)\d+(?![a-z\d])/,
    causeRewrites: [pathReading, numberedNames, streamEventModel, ...configResponseNames],
  },
  {
    id: 'method-name-scope-reading',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference reads the method's params type by its namespace path (Anthropic.Messages.BatchCreateParams, Anthropic.ModelRetrieveParams) because Beta declares a second type of that name, which the generated SDK numbers instead, and the namer writes a name two exported declarations share as its first export path (createReferenceNamer; see method-name-scope; ruling OM-12). Widened to the list methods, the class members and the MessageCreateParams union read through its mode aliases (Task 223d). The other causes these rows carry (the stream event model and the response names, config inputs) show once both sides read the same.",
    owner: 'F7 (phase 2)',
    aspects: [
      SurfaceDifferenceAspect.resourceSignatures,
      SurfaceDifferenceAspect.memberSignatures,
      SurfaceDifferenceAspect.type,
    ],
    symbolPattern:
      /^(messages\.batches\.(create|list)|messages\.countTokens|messages\.create|models\.(list|retrieve)|Anthropic\.(Messages\.Batches#(create|list)|Models#(list|retrieve)|MessageCreateParams))$/,
    valuePattern: /\bAnthropic\.\w/,
    causeRewrites: [pathReading, streamEventModel, ...configResponseNames],
  },
  {
    id: 'results-hand-written',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'batches.results resolves to a plain Promise, not an APIPromise: the reference method is custom, retrieving the batch, throwing when it has no results_url, and fetching that URL as JSONL (AN src/resources/messages/batches.ts:148-169; beta src/resources/beta/messages/batches.ts:205, which takes params: BatchResultsParams). UNCONFIRMED that it is hand-written rather than generated; nothing in the spec gives results_url that role.',
    owner: 'F37 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /^(beta\.)?messages\.batches\.results$|^Anthropic\.(Beta\.)?Messages\.Batches#results$/,
    valuePattern: /\) => Promise<JSONLDecoder</,
    causeRewrites: [
      { pattern: /\bAPIPromise</g, replacement: 'Promise<' },
      { pattern: /(\?\w+Params\d*) \| null/g, replacement: '$1' },
      numberedNames,
      pathReading,
    ],
  },
  {
    id: 'response-model-names',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "The method returns a type api.md names DeletedFile, FileMetadata or DeletedMessageBatch, which no spec component names (the spec has FileDeleteResponse, FileMetadataSchema and DeleteMessageBatchResponse), so only the real config's model gives the name (api-md-name-without-component). Only those names differ: the two sides are equal once they are read alike (Task 223d fix round).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^(beta\.files\.(delete|retrieveMetadata|upload)|messages\.batches\.delete)$/,
    causeRewrites: [...configResponseNames, pathReading],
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
      "RequestOptions#defaultBaseURL and buildURL's third argument serve the reference's per-endpoint servers (with #baseURLOverridden), which the M2a client plan's Global Constraints rule out of the runtime: stainlex has no per-endpoint servers.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^((Base)?Anthropic#buildURL|Anthropic\.RequestOptions#defaultBaseURL)$/,
  },
  {
    id: 'page-runtime-departures',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "Departures of the page runtime recorded as forced by stainlex's own runtime (F21 status notes, M1b task 43; upheld by ruling OM-13): a generated page constructor takes body: unknown, as AbstractPage does, and casts it, where the reference types it as its response interface; and the page constructor type is the runtime's PageConstructor, which the reference spells inline (new (...args: ConstructorParameters<typeof AbstractPage>) => PageClass, through its Pagination import in the client). The two constructor types are structurally equal. measured on 2026-11-10 (Task 223d).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /^(Anthropic\.(Page|TokenPage|PageCursor)#constructor|PagePromise#constructor|(Base)?Anthropic#requestAPIList)$/,
  },
  {
    id: 'runtime-typed-forms',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference writes Object and any where the runtime writes object and unknown or a named type: static generate and makeStatusError's error body (Object, and undefined when the body is not JSON), APIPromise#then and #catch's rejection reason (any; PagePromise inherits them), getAPIList's page constructor (new (...args: any[])). no-wrapper-object-types and no-explicit-any bind the runtime and AN's any is re-implemented typed (M2a client plan, Global Constraints).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /(#static generate|#makeStatusError|^(API|Page)Promise#(then|catch)|#getAPIList)$/,
    valuePattern: /\bObject\b|\bany\b/,
    causeRewrites: [
      { pattern: /new \(\.\.\.args: any\[\]\) => (\w+)/g, replacement: 'PageConstructor<$1>' },
      { pattern: /\bObject\b/g, replacement: 'object' },
      { pattern: /\bany\b/g, replacement: 'unknown' },
      { pattern: /\bobject \| undefined\b/g, replacement: 'object' },
    ],
  },
  {
    id: 'runtime-own-members',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "Members the runtime has for its own features: APIPromise's and PagePromise's [Symbol.species] (Promise, so the base class's methods never build an APIPromise; M2a task 22 review M4); RequestOptions#__security, how a method selects its credentials under per-endpoint security (F11, ruling M2-Q16); defaultQuery() returning unknown values, because client options sent as query parameters need not be strings (F10, OptionTransportService).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /^((API|Page)Promise#static \[Symbol\.species\]|Anthropic\.RequestOptions#__security|(Base)?Anthropic#defaultQuery)$/,
  },
  {
    id: 'request-options-own-keys',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The RequestOptions type differs only by __security, the runtime's own (see runtime-own-members), and defaultBaseURL, the reference's (see per-endpoint-base-url); surface-classification.spec.ts checks that no other key differs. Matched while the generated type still has __security.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.type],
    symbolPattern: /^Anthropic\.RequestOptions$/,
    generatedValuePattern: /\b__security\?:/,
  },
  {
    id: 'api-key-setter',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'The reference declares an async ApiKeySetter and accepts it for apiKey, but never honours it (client.ts:418 stores a non-string key as null). Writing the type without behaviour would mislead, and implementing it is new behaviour (ruling OM-12).',
    owner: 'F11 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export, SurfaceDifferenceAspect.memberType],
    symbolPattern: /^(Anthropic\.ApiKeySetter|ClientOptions#apiKey)$/,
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
      'The client and runtime files (client, core, internal) differ from the published Stainless 0.85.0 shape that SDK runtime files follow (repo CLAUDE.md), where no earlier rule explains why. After Tasks 223b and 223d no row of Anthropic 0.85.0 is left here; the rule stays as the guard for a new one.',
    owner: 'Task 223',
    modulePattern: /^(client|core\/|internal\/)/,
  },
  {
    id: 'list-methods',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A list method whose signature differs for a reason no earlier rule names. Since Task 223a every list returns PagePromise of its page; the rule stays as the guard for a new list-method difference.',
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
    id: 'param-form-of-both-sided-model',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'A declared model used on both sides of the wire is written twice, X and XParam (TS-2, OD-6, from Cloudflare pairs such as EveryoneRule and EveryoneRuleParam), but Anthropic writes Model, Base64PDFSource and the *ErrorCode enums once on both sides. Which key or rule produces the pair is UNCONFIRMED (TypeScript output observed: "A model used in requests and responses"), so no rule fits both SDKs yet (Task 223c). Widened to BetaRequestDocumentBlock#source, which names BetaBase64PDFSourceParam (Task 223d).',
    owner: 'F7 (phase 2)',
    alternatives: [
      {
        aspects: [SurfaceDifferenceAspect.export],
        side: SurfaceDifferenceSide.generatedOnly,
        symbolPattern: /^Anthropic\.(Messages\.)?\w+Param$/,
      },
      {
        aspects: [SurfaceDifferenceAspect.memberType],
        side: SurfaceDifferenceSide.both,
        symbolPattern:
          /^Anthropic\.MessageC\w+Params(\.\w+)?#model$|^Anthropic\.Beta\.BetaRequestDocumentBlock#source$/,
      },
    ],
  },
  {
    id: 'beta-param-form-of-both-sided-model',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'The Param form of a declared Beta model the generated SDK alone exports (BetaBase64PDFSourceParam, BetaDirectCallerParam, BetaPlainTextSourceParam, BetaServerToolCallerParam and the *ErrorCodeParam enums), for the cause param-form-of-both-sided-model names; each base model was checked declared in the config, measured on 2026-11-10 (Task 223d).',
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.generatedOnly,
    symbolPattern: /^Anthropic\.Beta\.(Messages\.)?Beta\w+Param$/,
  },
  {
    id: 'messages-create-overloads',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "messages.create's overloads differ in three ways, none a fix: the streaming overload yields Stream<Message> where the reference yields Stream<RawMessageStreamEvent>, an api.md name no spec component names, so the derived config gives no stream event model (config-reference-resources, the documented default; Task 223b); Message reads as Anthropic.Message beside the generated MessageCreateParams.Message (undeclared-component-types, ruling OM-11); and the params read by their path on the reference side only, because Beta's twins are numbered (method-name-scope-reading, ruling OM-12) (Tasks 223c, 223d).",
    owner: 'the real Stainless config (phase 2, stainlex adopt); F7 (phase 2) for the name scope',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^Anthropic\.Messages#create$/,
    causeRewrites: [pathReading, streamEventModel],
  },
  {
    id: 'nested-deprecated-model-alias',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'The reference keeps a deprecated alias, WebSearchTool20250305.UserLocation = Messages.UserLocation, for a model that once was nested. No source says when Stainless writes one; UNCONFIRMED, two instances of one shape (Task 223c).',
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    symbolPattern: /^Anthropic\.Messages\.WebSearchTool\d+\.UserLocation$/,
  },
  {
    id: 'resource-namespace-omits-model',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference's Messages namespace leaves out WebSearchToolResultErrorCode, which api.md lists under Messages and the client namespace exports. The Beta namespace likewise leaves out BetaIterationsUsage while it re-exports BetaUsage and BetaMessageIterationUsage (AN resources/beta/beta.d.ts; Task 223d). No source explains the omission; UNCONFIRMED, two instances.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.generatedOnly,
    symbolPattern:
      /^Anthropic\.(Messages\.WebSearchToolResultErrorCode|Beta\.BetaIterationsUsage)$/,
  },
  {
    id: 'free-form-object-as-unknown',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'Tool.InputSchema.properties (and BetaTool.InputSchema.properties, the same spec shape, Task 223d), an object with no properties and additionalProperties: true, is written unknown | null by the reference and as a string-keyed map by stainlex. The reference writes the same spec shape as { [key: string]: unknown } in JSONOutputFormat.schema, and a map of a {} value as an index object (TypeScript output observed), so no spec-side rule is evidenced and the SDK model reads true and {} alike; the OM-11 fix is not built (Task 223c report). UNCONFIRMED; TypeScript type writer, not naming.',
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberType],
    symbolPattern: /^Anthropic\.(Messages\.Tool|Beta\.BetaTool)\.InputSchema#properties$/,
  },
  {
    id: 'undeclared-component-types',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "A spec component the derived config declares no model for, because its api.md name (TextBlock, TextBlockParam, MessageParam, RawContentBlockDelta, ErrorObject, MessageTokensCount) has no same-named component (derivation log, models rule). V1 writes such a $ref inline at each use and declares an inline union variant or array item under its parent's namespace (F7 rulings; O7, IS), so the generated SDK alone exports ContentBlock.ResponseTextBlock, MessageCreateParams.Message or UnionVariant1, and the types nested in them, where the real config's model gives TextBlock. Generated-only exports of the measured name shapes under the measured parents, measured on 2026-11-10 (Task 223c); config input by OM-11.",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.generatedOnly,
    symbolPattern:
      /^Anthropic\.((CitationsDelta|ContentBlock|ContentBlockDeltaEvent|ContentBlockSource|ContentBlockStartEvent|ErrorResponse|MessageCountTokensParams|MessageCreateParams)\.(Response\w+|Request\w+|\w+ContentBlockDelta|APIError|BashTool\d+|TextEditor\d+|ToolSearchTool\w+|WebFetchTool\d+|UnionVariant\d+|Message)(\.\w+)*|(Messages\.)?MessageCountTokensResponse)$/,
  },
  {
    id: 'undeclared-component-nested-types',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "The undeclared-component cause (see undeclared-component-types; ruling OM-11) under the parents the Beta and batches re-exports (Task 223a) made visible, and the tool shapes the api.md rule now leaves to the generated side: a generated-only export whose first nested name is a spec component the derived config declares no model for (BetaResponseTextBlock, BetaRequestTextBlock, BetaClearThinking20251015, RequestCounts, CanceledResult, CodeExecutionTool20250522, …; each checked against the spec's components and the config's models) or the property-named copy of one (BetaRequestDocumentBlock.Citations, of BetaRequestCitationsConfig), with the types nested in it. measured on 2026-11-10 (Task 223d).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.generatedOnly,
    symbolPattern:
      /^Anthropic\.(Beta\.(Messages\.Batches\.)?|Messages\.Batches\.)?(Beta)?(CitationsDelta|ContentBlock|ContentBlockSource|ContextManagementConfig|MessageBatch|MessageBatchIndividualResponse|MessageCountTokensParams|MessageCreateParams|RequestDocumentBlock)\.(Beta(Response|Request)\w+|BetaClear\w+|BetaCompact\d+|RequestCounts|(Beta)?(Canceled|Errored|Expired|Succeeded)Result|(CodeExecutionTool|MemoryTool|WebSearchTool)\d+|Citations)(\.\w+)*$/,
  },
  {
    id: 'undeclared-component-reference-types',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "The reference side of the undeclared-component cause (ruling OM-11): a reference-only export named for a spec component the derived config declares no model for, because its api.md name drops the component's digit underscore (CodeExecutionTool20250522 for CodeExecutionTool_20250522, WebFetchTool20250910, MemoryTool20250818, ServerToolCaller20260120, ToolSearchToolRegex20251119, and Beta's); the generated SDK has the same name only as a nested inline copy, so the api.md rule (api-md-name-without-component) leaves the row. Each name was checked against the spec's components and the config's models, measured on 2026-11-10 (Task 223d).",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.referenceOnly,
    symbolPattern:
      /^Anthropic\.(Beta\.)?(Messages\.)?(Beta)?(CodeExecutionTool|MemoryTool|ServerToolCaller|ToolSearchToolRegex|WebFetchTool|WebSearchTool)\d+$/,
  },
  {
    id: 'nullable-model-alias',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "BetaIterationsUsage, a component that is itself nullable (anyOf array or null), is written type BetaIterationsUsage = Array<…> | null, so its uses (BetaUsage#iterations, BetaMessageDeltaUsage#iterations) are not nullable; the reference writes the alias without null and puts | null at each use. No recorded decision covers a component that is itself nullable (D56 covers only a collapsing allOf alias); where Stainless puts the null is UNCONFIRMED beyond this one model, and changing the type writer moves other SDKs' output. Re-owned (ruling OM-13). measured on 2026-11-10 (Task 223d).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.type, SurfaceDifferenceAspect.memberNullable],
    symbolPattern:
      /^Anthropic\.Beta\.(Messages\.BetaIterationsUsage|Beta(MessageDelta)?Usage#iterations)$/,
  },
  {
    id: 'input-schema-required-readonly',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'BetaTool.InputSchema#required reads Array<string> | ReadonlyArray<string> in the reference, where the spec gives an array of strings and stainlex writes Array<string>; the non-beta Tool.InputSchema#required matches. No source says why one copy accepts a readonly array; UNCONFIRMED (likely an edit to the reference), one instance. Re-owned (ruling OM-13). measured on 2026-11-10 (Task 223d).',
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberType],
    symbolPattern: /^Anthropic\.Beta\.BetaTool\.InputSchema#required$/,
  },
  {
    id: 'reference-helper-type',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "BetaToolResultContentBlockParam = Extract<BetaToolResultBlockParam['content'], any[]>[number] is a helper type api.md does not list and no spec component names (AN resources/beta/messages/messages.d.ts:1886). It sits in a generated file, and design §3.1's hand-written rule is by module, so it is not classed custom by rule; UNCONFIRMED whether it is custom; one instance. Re-owned (ruling OM-13). measured on 2026-11-10 (Task 223d).",
    owner: 'F37 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    side: SurfaceDifferenceSide.referenceOnly,
    symbolPattern: /^Anthropic\.Beta\.Messages\.BetaToolResultContentBlockParam$/,
  },
  {
    id: 'undeclared-component-holders',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "A spec component the derived config declares no model for, because its api.md name (TextBlock, TextBlockParam, MessageParam, RawContentBlockDelta, ErrorObject, MessageTokensCount) has no same-named component (derivation log, models rule). V1 writes such a $ref inline at each use and declares an inline union variant or array item under its parent's namespace (F7 rulings; O7, IS), so a type holding such a component reads it as the inline copy, gains a namespace for it, or (countTokens) returns the inferred MessageCountTokensResponse, where the reference names the real config's model. The listed holders, both sides present, measured on 2026-11-10 (Task 223c); widened to the #messages members (InputMessage, api.md MessageParam) and to the Beta and batches holders whose generated text or namespace holds a measured undeclared-component name, measured on 2026-11-10 (Task 223d); config input by OM-11.",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [
      SurfaceDifferenceAspect.kinds,
      SurfaceDifferenceAspect.type,
      SurfaceDifferenceAspect.memberType,
      SurfaceDifferenceAspect.memberSignatures,
    ],
    side: SurfaceDifferenceSide.both,
    hasEqualVariantCount: true,
    symbolPattern:
      /^Anthropic\.(CitationsDelta|ContentBlock|ContentBlockDeltaEvent|ContentBlockSource|ContentBlockStartEvent|ErrorResponse|MessageCountTokensParams|MessageStreamEvent|Beta\.BetaErrorResponse#error|CitationsDelta#citation|ContentBlockDeltaEvent#delta|ContentBlockSource#content|ContentBlockStartEvent#content_block|ErrorResponse#error|(MessageCountTokensParams|(MessageCreateParams\.)?MessageCreateParams(Non)?Streaming)#(system|tools|messages)|MessageStartEvent#message|Messages#countTokens)$|^Anthropic\.(Beta\.(Messages\.Batches\.)?|Messages\.Batches\.)(Beta)?(CitationsDelta|ContentBlock|ContentBlockSource|ContextManagementConfig|MessageBatch|MessageBatchIndividualResponse|RequestDocumentBlock)(#(citation|content|edits|request_counts|citations))?$/,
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
