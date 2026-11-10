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
    id: 'sub-resource-namespaces',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A resource namespace does not re-export its sub-resources (Beta.Messages, Beta.Models, Beta.Files, Beta.Skills, Messages.Batches) or their types, so none of their names is reachable from the client namespace, and references to the namespaces read differently.',
    owner: 'Task 223',
    modulePattern: /^resources\/(beta\/(messages|models|files|skills)|messages\/batches)/,
  },
  {
    id: 'sub-resource-properties',
    differenceClass: SurfaceDifferenceClass.fix,
    reason:
      'A client or resource property holding a sub-resource reads differently because the sub-resource namespace is not re-exported (see sub-resource-namespaces).',
    owner: 'Task 223',
    aspects: [SurfaceDifferenceAspect.memberType],
    symbolPattern: /#(messages|models|batches|files|skills|versions)$/,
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
      'The client and runtime files (client, core, internal) differ from the published Stainless 0.85.0 shape that SDK runtime files follow (repo CLAUDE.md): method signatures, error members, static toFile, request options, upload types and the API key setter. UNCONFIRMED that each difference is one Stainless output has rather than a hand edit in the reference.',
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
