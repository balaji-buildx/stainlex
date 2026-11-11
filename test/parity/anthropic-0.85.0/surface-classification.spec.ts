import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { SurfaceDifferenceAspect } from '../enums/surface-difference-aspect.enum.js';
import type { ISurfaceDeclarationIndex } from '../interfaces/i-surface-declaration-index.js';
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

/**
 * The export paths the path-reading specs read, lower-cased, with the declarations they reach, as
 * the Anthropic run indexes them: re-exports of one declaration share it.
 */
const anthropicDeclarations: ISurfaceDeclarationIndex = {
  reference: new Map([
    ['anthropic.modelretrieveparams', 'resources/models#ModelRetrieveParams'],
    ['anthropic.models.modelretrieveparams', 'resources/models#ModelRetrieveParams'],
  ]),
  generated: new Map([
    [
      'anthropic.beta.messages.batchdeleteresponse',
      'resources/beta/messages/batches#BatchDeleteResponse',
    ],
    [
      'anthropic.beta.messages.batches.batchdeleteresponse',
      'resources/beta/messages/batches#BatchDeleteResponse',
    ],
    [
      'anthropic.beta.messagecounttokensresponse',
      'resources/beta/messages/messages#MessageCountTokensResponse',
    ],
    [
      'anthropic.beta.messages.messagecounttokensresponse',
      'resources/beta/messages/messages#MessageCountTokensResponse',
    ],
    [
      'anthropic.beta.messages.batchcreateparams.request.params',
      'resources/beta/messages/batches#Params',
    ],
    ['anthropic.beta.messages.x', 'resources/beta/messages/messages#X'],
    ['anthropic.messages.x', 'resources/messages/messages#X'],
    ['anthropic.messagecreateparams', 'resources/messages/messages#MessageCreateParams'],
    ['anthropic.messages.messagecreateparams', 'resources/messages/messages#MessageCreateParams'],
    ['anthropic.beta.messagecreateparams', 'resources/beta/messages/messages#MessageCreateParams'],
    [
      'anthropic.beta.messages.messagecreateparams',
      'resources/beta/messages/messages#MessageCreateParams',
    ],
  ]),
};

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
 * @returns the rule id.
 */
function classify(row: ISurfaceDifference): string | null {
  const [classified] = classifySurfaceDifferences([row], surfaceClassificationRules, {
    namesWithoutComponent: new Set(),
    generatedNames: new Set(),
    undeclaredComponentCopies: { roots: new Set(), holders: new Set() },
    declarationsByPath: anthropicDeclarations,
  });
  return classified?.ruleId ?? null;
}

/**
 * Gives the id of the rule that classes each of several rows classed together, so a twin or a
 * reuse row can be read, or `null`.
 *
 * @param rows - the differences.
 * @returns one rule id per row.
 */
function classifyRows(rows: readonly ISurfaceDifference[]): Array<string | null> {
  return classifySurfaceDifferences(rows, surfaceClassificationRules, {
    namesWithoutComponent: new Set(),
    generatedNames: new Set(),
    undeclaredComponentCopies: { roots: new Set(), holders: new Set() },
    declarationsByPath: anthropicDeclarations,
  }).map(({ ruleId }) => ruleId);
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
  memberType,
  type,
  export: exportAspect,
} = SurfaceDifferenceAspect;

describe('the Anthropic 0.85.0 classification rules of Task 223b', () => {
  it('class a numbered beta method type as a fix (resource-method-signatures, or list-methods for a list) now that the method-name scope is per family (M5c, task 492), and leave any other list difference to list-methods', () => {
    expect(
      classify(
        toRow(
          'beta.models.retrieve',
          resourceSignatures,
          '(string, ?Anthropic.Beta.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<BetaModelInfo>',
          '(string, ?ModelRetrieveParams2 | null, ?RequestOptions) => APIPromise<BetaModelInfo>',
        ),
      ),
    ).toBe('resource-method-signatures');
    expect(
      classify(
        toRow(
          'beta.models.list',
          resourceSignatures,
          '(?Anthropic.Beta.ModelListParams | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
          '(?ModelListParams2 | null, ?RequestOptions) => PagePromise<BetaModelInfosPage, BetaModelInfo>',
        ),
      ),
    ).toBe('list-methods');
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

  it('class a params type read by its path on one side only as multi-cause-difference, and a changed response name as a fix (M5c, task 492)', () => {
    expect(
      classify(
        toRow(
          'models.retrieve',
          resourceSignatures,
          '(string, ?Anthropic.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
          '(string, ?ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>',
        ),
      ),
    ).toBe('multi-cause-difference');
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
          '(string, ?BatchResultsParams | null, ?RequestOptions) => APIPromise<JSONLDecoder<BetaMessageBatchIndividualResponse>>',
        ),
      ),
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
    ).toBe('resource-method-signatures');
  });

  it('class the config-named responses and the error type field', () => {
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
  });

  it('class a RequestOptions type that differs in a value as a runtime shape, and the API key setter (OM-12)', () => {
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

  it('RequestOptions differs from the reference by the __security stand-in only, which an SDK without per-endpoint security does not write', () => {
    const referenceRoot = dirname(createRequire(import.meta.url).resolve('@anthropic-ai/sdk'));
    const referenceKeys = listRequestOptionsKeys(
      join(referenceRoot, 'src/internal/request-options.ts'),
    );
    const runtimeKeys = listRequestOptionsKeys(runtimeRequestOptionsPath);

    expect(referenceKeys.filter((key) => !runtimeKeys.includes(key))).toEqual([]);
    expect(runtimeKeys.filter((key) => !referenceKeys.includes(key))).toEqual(['__security']);
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 223d', () => {
  it('leave a numbered Beta name and its reference twin to no phase 2 rule now that the method-name scope is per family (M5c, task 492), and class a resource type by its module', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Beta.MessageCreateParams2.Message.Content',
          exportAspect,
          null,
          'interface',
        ),
      ),
    ).toBeNull();
    expect(
      classify(toRow('Anthropic.Beta.Models.ModelListParams', exportAspect, 'interface', null)),
    ).toBeNull();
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

  it('class the batch params copy as a re-owned naming pattern (OM-10), and leave a reappearing list body or page alias unclassed (task 493)', () => {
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
    ).toBeNull();
    expect(
      classify(
        toRow('Anthropic.Beta.SkillListResponsesPageCursor', exportAspect, 'typeAlias', null),
      ),
    ).toBeNull();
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

describe('the Anthropic 0.85.0 classification rules of Task 492 (ruling ON-28)', () => {
  const deleteReference =
    '(string, ?BatchDeleteParams | null, ?RequestOptions) => APIPromise<BetaDeletedMessageBatch>';

  it('class a signature whose every difference is path reading, the stream event model or a config-only response name as multi-cause-difference', () => {
    expect(
      classify(
        toRow(
          'beta.messages.batches.delete',
          resourceSignatures,
          deleteReference,
          '(string, ?BatchDeleteParams | null, ?RequestOptions) => APIPromise<Anthropic.Beta.Messages.BatchDeleteResponse>',
        ),
      ),
    ).toBe('multi-cause-difference');
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages#countTokens',
          memberSignatures,
          '(Anthropic.Beta.MessageCountTokensParams, ?RequestOptions) => APIPromise<BetaMessageTokensCount>',
          '(Anthropic.Beta.MessageCountTokensParams, ?RequestOptions) => APIPromise<Anthropic.Beta.MessageCountTokensResponse>',
        ),
      ),
    ).toBe('multi-cause-difference');
  });

  it('leave a signature with one more difference, a dropped argument, a fix', () => {
    expect(
      classify(
        toRow(
          'beta.messages.batches.delete',
          resourceSignatures,
          deleteReference,
          '(string, ?RequestOptions) => APIPromise<Anthropic.Beta.Messages.BatchDeleteResponse>',
        ),
      ),
    ).toBe('resource-method-signatures');
  });

  it('class a Beta copy and its holder by cause, and leave the same rows a fix when no holder aligns', () => {
    const holder = inModule(
      toRow(
        'Anthropic.Beta.MessageCountTokensParams#messages',
        memberType,
        'Array<BetaMessageParam>',
        'Array<Anthropic.Beta.MessageCountTokensParams.Message>',
      ),
      'resources/beta/messages/messages',
    );
    const copy = inModule(
      toRow(
        'Anthropic.Beta.MessageCountTokensParams.Message.Content',
        exportAspect,
        null,
        'interface',
      ),
      'resources/beta/messages/messages',
    );
    const classifyWith = (
      roots: readonly string[],
      holders: readonly string[],
    ): Array<string | null> =>
      classifySurfaceDifferences([holder, copy], surfaceClassificationRules, {
        namesWithoutComponent: new Set(),
        generatedNames: new Set(),
        undeclaredComponentCopies: { roots: new Set(roots), holders: new Set(holders) },
        declarationsByPath: anthropicDeclarations,
      }).map(({ ruleId }) => ruleId);

    expect(
      classifyWith(['Anthropic.Beta.MessageCountTokensParams.Message'], [holder.symbol]),
    ).toEqual(['undeclared-component-holders', 'undeclared-component-nested-types']);
    expect(classifyWith([], [])).toEqual(['resource-type-naming', 'resource-type-naming']);
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 492 (ruling ON-30)', () => {
  const twinModel = toRow(
    'Anthropic.MessageCountTokensParams#model',
    memberType,
    'Model',
    'ModelParam',
  );
  const betaModel = toRow(
    'Anthropic.Beta.MessageCountTokensParams#model',
    memberType,
    'Model',
    'ModelParam',
  );

  it('class a Beta row by the rule that classes its non-Beta twin with the same difference', () => {
    expect(classifyRows([twinModel, betaModel])).toEqual([
      'param-form-of-both-sided-model',
      'param-form-of-both-sided-model',
    ]);
    expect(
      classifyRows([
        toRow('Anthropic.Messages.BatchDeleteResponse', exportAspect, null, 'interface'),
        toRow('Anthropic.Beta.Messages.BatchDeleteResponse', exportAspect, null, 'interface'),
      ]),
    ).toEqual(['response-model-name-uses', 'response-model-name-uses']);
  });

  it('leave a Beta row a fix when its twin is absent or differs otherwise', () => {
    expect(classifyRows([inModule(betaModel, 'resources/beta/messages/messages')])).toEqual([
      'resource-type-naming',
    ]);
    expect(
      classifyRows([
        twinModel,
        inModule({ ...betaModel, reference: 'Model | string' }, 'resources/beta/messages/messages'),
      ]),
    ).toEqual(['param-form-of-both-sided-model', 'resource-type-naming']);
  });

  it('class a member type that differs by path reading alone as multi-cause-difference, and one more difference as a fix', () => {
    const pathRead = toRow(
      'Anthropic.Beta.Messages.BatchCreateParams.Request#params',
      memberType,
      'Params',
      'Anthropic.Beta.Messages.BatchCreateParams.Request.Params',
    );

    expect(classify(pathRead)).toBe('multi-cause-difference');
    expect(
      classify(
        inModule({ ...pathRead, reference: 'OtherParams' }, 'resources/beta/messages/batches'),
      ),
    ).toBe('resource-type-naming');
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 492 (ruling ON-32)', () => {
  const reuseRow = toRow(
    'Anthropic.Messages.BatchCreateParams.Request#params',
    memberType,
    'Anthropic.MessageCreateParams.MessageCreateParamsNonStreaming',
    'Anthropic.Messages.BatchCreateParams.Request.Params',
  );
  const reusedMember = toRow(
    'Anthropic.MessageCreateParams.MessageCreateParamsNonStreaming#model',
    memberType,
    'Model',
    'ModelParam',
  );
  const betaMember = inModule(
    toRow(
      'Anthropic.Beta.Messages.BatchCreateParams.Request.Params#model',
      memberType,
      'Model',
      'ModelParam',
    ),
    'resources/beta/messages/batches',
  );

  it("class a member of a reused container by the reused type's member of the same name, with the same difference", () => {
    expect(classifyRows([reuseRow, reusedMember, betaMember])).toEqual([
      'batch-params-type-reuse',
      'param-form-of-both-sided-model',
      'param-form-of-both-sided-model',
    ]);
  });

  it('leave it a fix with no recorded reuse, another member name or another difference', () => {
    expect(classifyRows([reusedMember, betaMember])[1]).toBe('resource-type-naming');
    expect(
      classifyRows([
        reuseRow,
        reusedMember,
        { ...betaMember, symbol: 'Anthropic.Beta.Messages.BatchCreateParams.Request.Params#tools' },
      ])[2],
    ).toBe('resource-type-naming');
    expect(
      classifyRows([reuseRow, reusedMember, { ...betaMember, reference: 'Model | string' }])[2],
    ).toBe('resource-type-naming');
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 492 (review I2)', () => {
  it('read a qualified name bare only where it is the same declaration as the bare name on the other side', () => {
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages#retrieve',
          memberSignatures,
          '(string, ?RequestOptions) => APIPromise<Anthropic.Beta.Messages.X>',
          '(string, ?RequestOptions) => APIPromise<Anthropic.Messages.X>',
        ),
      ),
    ).not.toBe('multi-cause-difference');
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages#retrieve',
          memberSignatures,
          '(string, ?RequestOptions) => APIPromise<X>',
          '(string, ?RequestOptions) => APIPromise<Anthropic.Messages.X>',
        ),
      ),
    ).not.toBe('multi-cause-difference');
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages#retrieve',
          memberSignatures,
          '(string, ?RequestOptions) => APIPromise<X>',
          '(string, ?RequestOptions) => APIPromise<Anthropic.Beta.Messages.X>',
        ),
      ),
    ).toBe('multi-cause-difference');
  });
});

describe('the Anthropic 0.85.0 classification rules of Task 492 (review R1)', () => {
  it('do not read an ancestor-qualified name bare where a nearer namespace declares the bare name', () => {
    const params = '(MessageCreateParams, ?RequestOptions) => APIPromise<BetaMessage>';
    const rootParams =
      '(Anthropic.MessageCreateParams, ?RequestOptions) => APIPromise<BetaMessage>';

    expect(
      classify(toRow('Anthropic.Beta.Messages#create', memberSignatures, params, rootParams)),
    ).not.toBe('multi-cause-difference');
    expect(
      classify(toRow('beta.messages.create', resourceSignatures, params, rootParams)),
    ).not.toBe('multi-cause-difference');
    expect(
      classify(
        toRow(
          'Anthropic.Beta.Messages#create',
          memberSignatures,
          params,
          '(Anthropic.Beta.MessageCreateParams, ?RequestOptions) => APIPromise<BetaMessage>',
        ),
      ),
    ).toBe('multi-cause-difference');
  });
});
