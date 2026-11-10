import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { ISurfaceDifference } from '../interfaces/i-surface-difference.js';
import { classifySurfaceDifferences } from '../surface-classifier.ts';
import { surfaceClassificationRules } from './surface-classification.ts';

/** The runtime's `request-options.ts`, which every generated SDK ships. */
const runtimeRequestOptionsPath = fileURLToPath(
  new URL(
    '../../../packages/targets/typescript/runtime/src/internal/request-options.ts',
    import.meta.url,
  ),
);

/** Builds one difference row. */
function toRow(
  symbol: string,
  aspect: SurfaceDifferenceAspect,
  reference: string | null,
  generated: string | null,
): ISurfaceDifference {
  return { symbol, aspect, reference, generated, module: null };
}

/** Gives a row declared in a module of the SDK. */
function inModule(row: ISurfaceDifference, module: string): ISurfaceDifference {
  return { ...row, module };
}

/**
 * Gives the id of the rule that classes a row with the Anthropic table, or `null`.
 *
 * @param row - the difference.
 * @param generatedPaths - the generated export paths the numbered twin condition reads.
 * @returns the rule id.
 */
function classify(row: ISurfaceDifference, generatedPaths: readonly string[] = []): string | null {
  const [classified] = classifySurfaceDifferences([row], surfaceClassificationRules, {
    namesWithoutComponent: new Set(),
    generatedNames: new Set(),
    generatedPaths: new Set(generatedPaths),
  });
  return classified?.ruleId ?? null;
}

/** Lists the member names of the `RequestOptions` type alias a source file declares. */
function listRequestOptionsKeys(path: string): string[] {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const alias = source.statements.find(
    (statement): statement is ts.TypeAliasDeclaration =>
      ts.isTypeAliasDeclaration(statement) && statement.name.text === 'RequestOptions',
  );
  const literal = alias?.type;
  if (literal === undefined || !ts.isTypeLiteralNode(literal)) {
    throw new Error(`${path} declares no RequestOptions type literal`);
  }
  return literal.members.map((member) => member.name?.getText(source) ?? '').sort();
}

const {
  resourceSignatures,
  memberSignatures,
  member,
  type,
  export: exportAspect,
} = SurfaceDifferenceAspect;

describe('the Anthropic 0.85.0 classification rules of Task 223b', () => {
  it('class a numbered beta method type as the D38 name scope (OM-12), a list method too, and leave any other list difference to list-methods', () => {
    expect(
      classify(
        toRow(
          'beta.models.retrieve',
          resourceSignatures,
          '(string, ?Anthropic.Beta.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<BetaModelInfo>',
          '(string, ?ModelRetrieveParams2 | null, ?RequestOptions) => APIPromise<BetaModelInfo>',
        ),
      ),
    ).toBe('method-name-scope');
    expect(
      classify(
        toRow(
          'beta.models.list',
          resourceSignatures,
          '(?Anthropic.Beta.ModelListParams | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
          '(?ModelListParams2 | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
        ),
      ),
    ).toBe('method-name-scope');
    expect(
      classify(
        toRow(
          'beta.models.list',
          resourceSignatures,
          '(?ModelListParams | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
          '(?ModelListParams | null, ?RequestOptions) => PagePromise<Page<BetaModelInfo>, BetaModelInfo>',
        ),
      ),
    ).toBe('list-methods');
  });

  it('class a path-read non-beta params type as the name scope, and release the row once both sides read alike', () => {
    expect(
      classify(
        toRow(
          'models.retrieve',
          resourceSignatures,
          '(string, ?Anthropic.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
          '(string, ?ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
        ),
      ),
    ).toBe('method-name-scope-reading');
    expect(
      classify(
        toRow(
          'models.retrieve',
          resourceSignatures,
          '(string, ?ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
          '(string, ?ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo2>',
        ),
      ),
    ).toBe('resource-method-signatures');
  });

  it('class batches.results as hand-written only when nothing else differs (223d fix round)', () => {
    const reference =
      '(string, ?RequestOptions) => Promise<JSONLDecoder<MessageBatchIndividualResponse>>';
    const withParams =
      '(string, ?BatchResultsParams | null, ?RequestOptions) => APIPromise<JSONLDecoder<MessageBatchIndividualResponse>>';
    const withoutParams =
      '(string, ?RequestOptions) => APIPromise<JSONLDecoder<MessageBatchIndividualResponse>>';

    expect(
      classify(toRow('messages.batches.results', resourceSignatures, reference, withParams)),
    ).toBe('resource-method-signatures');
    expect(
      classify(toRow('messages.batches.results', resourceSignatures, reference, withoutParams)),
    ).toBe('results-hand-written');
    expect(
      classify(
        toRow(
          'beta.messages.batches.results',
          resourceSignatures,
          '(string, ?BatchResultsParams, ?RequestOptions) => Promise<JSONLDecoder<BetaMessageBatchIndividualResponse>>',
          '(string, ?BatchResultsParams2 | null, ?RequestOptions) => APIPromise<JSONLDecoder<BetaMessageBatchIndividualResponse>>',
        ),
      ),
    ).toBe('results-hand-written');
  });

  it('class the config-named responses, the error type field, the base URL and the typed forms', () => {
    expect(
      classify(
        toRow(
          'beta.files.upload',
          resourceSignatures,
          '(FileUploadParams, ?RequestOptions) => APIPromise<FileMetadata>',
          '(FileUploadParams, ?RequestOptions) => APIPromise<FileUploadResponse>',
        ),
      ),
    ).toBe('response-model-names');
    expect(classify(toRow('RateLimitError#type', member, 'readonly property', null))).toBe(
      'error-type-field',
    );
    expect(
      classify(
        toRow(
          'Anthropic#buildURL',
          memberSignatures,
          '(string, ?string) => string',
          '(string) => string',
        ),
      ),
    ).toBe('per-endpoint-base-url');
    expect(
      classify(
        toRow(
          'APIPromise#catch',
          memberSignatures,
          '(?(any) => TResult) => Promise<TResult>',
          '(?(unknown) => TResult) => Promise<TResult>',
        ),
      ),
    ).toBe('runtime-typed-forms');
  });

  it('class requestAPIList by the recorded page runtime departures, and a typed-forms row without Object or any a runtime-shape fix', () => {
    expect(
      classify(
        toRow(
          'BaseAnthropic#requestAPIList',
          memberSignatures,
          '(new (...args: ConstructorParameters<typeof Pagination.AbstractPage>) => PageClass) => PagePromise<PageClass, Item>',
          '(PageConstructor<PageClass>) => PagePromise<PageClass, Item>',
        ),
      ),
    ).toBe('page-runtime-departures');
    expect(
      classify(
        inModule(
          toRow('Anthropic#getAPIList', memberSignatures, '(string) => Page', '(number) => Page'),
          'client',
        ),
      ),
    ).toBe('runtime-shape');
  });

  it("class the runtime's own members, the RequestOptions type while it has __security, and the API key setter (OM-12)", () => {
    expect(classify(toRow('Anthropic.RequestOptions#__security', member, null, 'property'))).toBe(
      'runtime-own-members',
    );
    expect(
      classify(
        toRow(
          'Anthropic.RequestOptions',
          type,
          '{ path?: string }',
          '{ __security?: X; path?: string }',
        ),
      ),
    ).toBe('request-options-own-keys');
    expect(
      classify(
        inModule(
          toRow('Anthropic.RequestOptions', type, '{ path?: string }', '{ path?: number }'),
          'internal/request-options',
        ),
      ),
    ).toBe('runtime-shape');
    expect(classify(toRow('Anthropic.ApiKeySetter', exportAspect, 'typeAlias', null))).toBe(
      'api-key-setter',
    );
  });

  it('RequestOptions differs from the reference by __security and defaultBaseURL only', () => {
    const referenceRoot = dirname(createRequire(import.meta.url).resolve('@anthropic-ai/sdk'));
    const referenceKeys = listRequestOptionsKeys(
      join(referenceRoot, 'src/internal/request-options.ts'),
    );
    const runtimeKeys = listRequestOptionsKeys(runtimeRequestOptionsPath);

    expect(referenceKeys.filter((key) => !runtimeKeys.includes(key))).toEqual(['defaultBaseURL']);
    expect(runtimeKeys.filter((key) => !referenceKeys.includes(key))).toEqual(['__security']);
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 223d', () => {
  it('class the numbered Beta names and their reference twins by the D38 name scope (OM-12)', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Beta.MessageCreateParams2.Message.Content',
          exportAspect,
          null,
          'interface',
        ),
      ),
    ).toBe('method-name-scope-types');
    expect(
      classify(toRow('Anthropic.Beta.Models.ModelListParams', exportAspect, 'interface', null), [
        'Anthropic.Beta.Models.ModelListParams2',
      ]),
    ).toBe('method-name-scope-twins');
    expect(
      classify(
        inModule(
          toRow('Anthropic.Beta.Models.ModelListParams', exportAspect, 'interface', null),
          'resources/beta/models',
        ),
      ),
    ).toBe('resource-type-naming');
    expect(
      classify(
        inModule(
          toRow('Anthropic.Beta.Models.ModelListParams', exportAspect, null, 'interface'),
          'resources/messages/messages',
        ),
      ),
    ).toBe('resource-type-naming');
  });

  it('class the measured undeclared-component names by side, and leave an unmeasured nested name a fix', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Beta.BetaContentBlock.BetaResponseTextBlock',
          exportAspect,
          null,
          'interface',
        ),
      ),
    ).toBe('undeclared-component-nested-types');
    expect(classify(toRow('Anthropic.WebFetchTool20250910', exportAspect, 'interface', null))).toBe(
      'undeclared-component-reference-types',
    );
    expect(
      classify(
        inModule(
          toRow('Anthropic.WebFetchTool20250910', exportAspect, null, 'interface'),
          'resources/messages/messages',
        ),
      ),
    ).toBe('resource-type-naming');
    expect(
      classify(
        inModule(
          toRow('Anthropic.Beta.BetaContentBlock.Metadata', exportAspect, null, 'interface'),
          'resources/messages/messages',
        ),
      ),
    ).toBe('resource-type-naming');
  });

  it('class a generated-only Beta Param form as the both-sided model rule, but never a reference-only one', () => {
    expect(
      classify(toRow('Anthropic.Beta.BetaDirectCallerParam', exportAspect, null, 'interface')),
    ).toBe('beta-param-form-of-both-sided-model');
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages.BetaToolResultContentBlockParam',
          exportAspect,
          'typeAlias',
          null,
        ),
      ),
    ).toBe('reference-helper-type');
  });

  it('class the batch params copy and the paginated response names as re-owned naming patterns (OM-10)', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Messages.BatchCreateParams.Request.Params.Metadata',
          exportAspect,
          null,
          'interface',
        ),
      ),
    ).toBe('batch-params-type-reuse');
    expect(
      classify(toRow('Anthropic.Models.ModelListResponse', exportAspect, null, 'interface')),
    ).toBe('paginated-response-naming');
    expect(
      classify(
        toRow('Anthropic.Beta.SkillListResponsesPageCursor', exportAspect, 'typeAlias', null),
      ),
    ).toBe('paginated-response-naming');
  });
});

describe('regressions a re-baseline must not absorb (223d fix round, the review probes)', () => {
  it('a dropped params argument on a path-read signature is a fix', () => {
    expect(
      classify(
        toRow(
          'models.retrieve',
          resourceSignatures,
          '(string, ?Anthropic.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
          '(string, ?RequestOptions) => APIPromise<ModelInfo>',
        ),
      ),
    ).toBe('resource-method-signatures');
  });

  it('a deleted list method and a missing Beta model are fixes', () => {
    const deletedList = inModule(
      toRow('Anthropic.Beta.Skills#list', member, 'method', null),
      'resources/beta/skills/skills',
    );
    const missingModel = inModule(
      toRow('Anthropic.Beta.BetaMessage', exportAspect, 'interface', null),
      'resources/beta/messages/messages',
    );

    expect(classify(deletedList)).toBe('resource-type-naming');
    expect(classify(missingModel)).toBe('resource-type-naming');
  });

  it('a list that stops paging is a fix before any naming rule', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Models#list',
          memberSignatures,
          '(?Anthropic.Beta.ModelListParams | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
          '(?ModelListParams2 | null, ?RequestOptions) => APIPromise<ModelListResponse2>',
        ),
      ),
    ).toBe('list-method-unpaged');
  });

  it('a typed-forms row with another change, and a holder that lost a variant, are fixes', () => {
    expect(
      classify(
        inModule(
          toRow(
            'APIError#static generate',
            memberSignatures,
            '(number | undefined, Object | undefined, string | undefined, Headers | undefined) => APIError',
            '(number | undefined, object | undefined) => APIError',
          ),
          'core/error',
        ),
      ),
    ).toBe('runtime-shape');
    expect(
      classify(
        inModule(
          toRow(
            'Anthropic.ContentBlock',
            type,
            'TextBlock | ThinkingBlock',
            'ContentBlock.ResponseTextBlock',
          ),
          'resources/messages/messages',
        ),
      ),
    ).toBe('resource-type-naming');
  });
});
