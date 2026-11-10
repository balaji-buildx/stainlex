import { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import { SurfaceDifferenceClass } from '../enums/surface-difference-class.enum.js';
import { SurfaceDifferenceSide } from '../enums/surface-difference-side.enum.js';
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
    id: 'method-name-scope',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The generated method's params or response type carries a numbered name (BatchCreateParams2, ModelRetrieveParams2): MethodTypeNamingService claims every inferred name in one SDK-wide set (D38), where the reference scopes names per top-level resource (Anthropic.Beta.Messages.BatchCreateParams beside Anthropic.Messages.BatchCreateParams). Changing the scope alters D38 and Name/Collision for every SDK, so it gets its own design (ruling OM-12). Matched on the generated text, so a row shows its other causes once the names are fixed.",
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    // A list method's row is list-methods' (Task 223a), whatever its names.
    valuePattern: /^(?![\s\S]*PagePromise<)/,
    generatedValuePattern: /(Params|Response)\d+(?![a-z\d])/,
  },
  {
    id: 'method-name-scope-reading',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference reads the method's params type by its namespace path (Anthropic.Messages.BatchCreateParams, Anthropic.ModelRetrieveParams) because Beta declares a second type of that name, which the generated SDK numbers instead (see method-name-scope; ruling OM-12). The other causes these rows carry (the stream event model and the response names, config inputs) show once both sides read the same.",
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern:
      /^(messages\.batches\.create|messages\.countTokens|messages\.create|models\.retrieve)$/,
    valuePattern: /\bAnthropic\.\w/,
  },
  {
    id: 'results-auth-header-params',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      'messages.batches.results takes a params argument holding only the x-api-key header parameter, which the derived config keeps as an operation parameter for want of an auth block (OD-59). Matched on the generated text, so the row moves on once Task 222 lands.',
    owner: 'Task 222',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^messages\.batches\.results$/,
    generatedValuePattern: /BatchResultsParams/,
  },
  {
    id: 'results-hand-written',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'batches.results resolves to a plain Promise, not an APIPromise: the reference method is custom, retrieving the batch, throwing when it has no results_url, and fetching that URL as JSONL (AN src/resources/messages/batches.ts:148-169; beta src/resources/beta/messages/batches.ts:205, which takes params: BatchResultsParams). UNCONFIRMED that it is hand-written rather than generated; nothing in the spec gives results_url that role.',
    owner: 'F37 (phase 2)',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
    symbolPattern: /^(beta\.)?messages\.batches\.results$/,
    valuePattern: /\) => Promise<JSONLDecoder</,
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
      "RequestOptions#defaultBaseURL and buildURL's third argument serve the reference's per-endpoint servers (with #baseURLOverridden), which the M2a client plan's Global Constraints rule out of the runtime: stainlex has no per-endpoint servers.",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^((Base)?Anthropic#buildURL|Anthropic\.RequestOptions#defaultBaseURL)$/,
  },
  {
    id: 'request-api-list-page-constructor',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      "requestAPIList's page constructor is the runtime's PageConstructor, which the reference spells new (...args: ConstructorParameters<typeof Pagination.AbstractPage>) through its Pagination namespace import. The runtime can spell it the same once the client exports the Pagination namespace; importing it now would change how PagePromise reads in every signature.",
    owner: 'Task 223a (pagination exports)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^(Base)?Anthropic#requestAPIList$/,
  },
  {
    id: 'runtime-typed-forms',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "The reference writes Object and any where the runtime writes object and unknown or a named type: static generate and makeStatusError's error body (Object, and undefined when the body is not JSON), APIPromise#then and #catch's rejection reason (any), getAPIList's page constructor (new (...args: any[])). no-wrapper-object-types and no-explicit-any bind the runtime and AN's any is re-implemented typed (M2a client plan, Global Constraints).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /(#static generate|#makeStatusError|^APIPromise#(then|catch)|#getAPIList)$/,
    valuePattern: /\bObject\b|\bany\b/,
  },
  {
    id: 'runtime-own-members',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      "Members the runtime has for its own features: APIPromise's [Symbol.species] (Promise, so the base class's methods never build an APIPromise; M2a task 22 review M4); RequestOptions#__security, how a method selects its credentials under per-endpoint security (F11, ruling M2-Q16); defaultQuery() returning unknown values, because client options sent as query parameters need not be strings (F10, OptionTransportService).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.member, SurfaceDifferenceAspect.memberSignatures],
    symbolPattern:
      /^(APIPromise#static \[Symbol\.species\]|Anthropic\.RequestOptions#__security|(Base)?Anthropic#defaultQuery)$/,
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
      'The client and runtime files (client, core, internal) differ from the published Stainless 0.85.0 shape that SDK runtime files follow (repo CLAUDE.md), where no earlier rule explains why. After Task 223b and its review (ruling OM-12) no row of Anthropic 0.85.0 is left here; the rule stays as the guard for a new one.',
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
    id: 'param-form-of-both-sided-model',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'A declared model used on both sides of the wire is written twice, X and XParam (TS-2, OD-6, from Cloudflare pairs such as EveryoneRule and EveryoneRuleParam), but Anthropic writes Model, Base64PDFSource and the *ErrorCode enums once on both sides. Which key or rule produces the pair is UNCONFIRMED (TypeScript output observed: "A model used in requests and responses"), so no rule fits both SDKs yet (Task 223c).',
    owner: 'F7 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export, SurfaceDifferenceAspect.memberType],
    symbolPattern:
      /^Anthropic\.(Messages\.)?\w+Param$|^Anthropic\.MessageC\w+Params(\.\w+)?#model$/,
  },
  {
    id: 'messages-create-overloads',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      "messages.create's overloads differ in three ways: the streaming overload yields Stream<Message> where the reference yields Stream<RawMessageStreamEvent> (see resource-method-signatures), the params read by their path on the reference side only (see name-qualification-follows-sub-resources), and Message reads as Anthropic.Message beside the generated MessageCreateParams.Message (undeclared-component-types) (Task 223c).",
    owner: 'Task 223 (resource-method-signatures)',
    aspects: [SurfaceDifferenceAspect.memberSignatures],
    symbolPattern: /^Anthropic\.Messages#create$/,
  },
  {
    id: 'name-qualification-follows-sub-resources',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'Only the reading of a type name differs: the reference reads MessageDeltaEvent.Delta, Tool.InputSchema, ModelRetrieveParams and the union MessageCreateParams (through its mode aliases) by their path because Beta declares a second Delta, InputSchema, ModelRetrieveParams, MessageCreateParamsNonStreaming and MessageCreateParamsStreaming, which the generated SDK does not re-export, and the namer writes a name two exported declarations share as its first export path (createReferenceNamer; see sub-resource-namespaces; Task 221 concern 3). Not a naming rule (Task 223c).',
    owner: 'Task 223 (sub-resource-namespaces)',
    side: SurfaceDifferenceSide.both,
    symbolPattern:
      /^Anthropic\.(MessageDeltaEvent#delta|Messages\.Tool#input_schema|Models#retrieve|MessageCreateParams)$/,
  },
  {
    id: 'list-response-follows-pagination',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'models.list returns its raw list response, so the generated SDK exports ModelListResponse where the reference returns a page of ModelInfo (see list-methods). Not a naming rule (Task 223c).',
    owner: 'Task 223 (list-methods)',
    aspects: [SurfaceDifferenceAspect.export],
    symbolPattern: /^Anthropic\.(Models\.)?ModelListResponse$/,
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
      "The reference's Messages namespace leaves out WebSearchToolResultErrorCode, which api.md lists under Messages and the client namespace exports. No source explains the omission; UNCONFIRMED, one instance (Task 223c).",
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.export],
    symbolPattern: /^Anthropic\.Messages\.WebSearchToolResultErrorCode$/,
  },
  {
    id: 'free-form-object-as-unknown',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason:
      'Tool.InputSchema.properties, an object with no properties and additionalProperties: true, is written unknown | null by the reference and as a string-keyed map by stainlex. The reference writes the same spec shape as { [key: string]: unknown } in JSONOutputFormat.schema, and a map of a {} value as an index object (TypeScript output observed), so no spec-side rule is evidenced and the SDK model reads true and {} alike; the OM-11 fix is not built (Task 223c report). UNCONFIRMED; TypeScript type writer, not naming.',
    owner: 'F21 (phase 2)',
    aspects: [SurfaceDifferenceAspect.memberType],
    symbolPattern: /^Anthropic\.Messages\.Tool\.InputSchema#properties$/,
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
    id: 'undeclared-component-holders',
    differenceClass: SurfaceDifferenceClass.configInput,
    reason:
      "A spec component the derived config declares no model for, because its api.md name (TextBlock, TextBlockParam, MessageParam, RawContentBlockDelta, ErrorObject, MessageTokensCount) has no same-named component (derivation log, models rule). V1 writes such a $ref inline at each use and declares an inline union variant or array item under its parent's namespace (F7 rulings; O7, IS), so a type holding such a component reads it as the inline copy, gains a namespace for it, or (countTokens) returns the inferred MessageCountTokensResponse, where the reference names the real config's model. The listed holders, both sides present, measured on 2026-11-10 (Task 223c); config input by OM-11.",
    owner: 'the real Stainless config (phase 2, stainlex adopt)',
    aspects: [
      SurfaceDifferenceAspect.kinds,
      SurfaceDifferenceAspect.type,
      SurfaceDifferenceAspect.memberType,
      SurfaceDifferenceAspect.memberSignatures,
    ],
    side: SurfaceDifferenceSide.both,
    symbolPattern:
      /^Anthropic\.(CitationsDelta|ContentBlock|ContentBlockDeltaEvent|ContentBlockSource|ContentBlockStartEvent|ErrorResponse|MessageCountTokensParams|MessageStreamEvent|Beta\.BetaErrorResponse#error|CitationsDelta#citation|ContentBlockDeltaEvent#delta|ContentBlockSource#content|ContentBlockStartEvent#content_block|ErrorResponse#error|(MessageCountTokensParams|(MessageCreateParams\.)?MessageCreateParams(Non)?Streaming)#(system|tools)|MessageStartEvent#message|Messages#countTokens)$/,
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
