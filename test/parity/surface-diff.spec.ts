import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { extractSurface, type ISdkSurface } from '@stainlex/surface';

import { SurfaceChecklistItem } from './enums/surface-checklist-item.enum.js';
import { SurfaceDifferenceAspect } from './enums/surface-difference-aspect.enum.js';
import { SurfaceDifferenceClass } from './enums/surface-difference-class.enum.js';
import { SurfaceDifferenceSide } from './enums/surface-difference-side.enum.js';
import type { IClassifiedSurfaceDifference } from './interfaces/i-classified-surface-difference.js';
import type { ISurfaceChecklistRow } from './interfaces/i-surface-checklist-row.js';
import type { ISurfaceClassificationRule } from './interfaces/i-surface-classification-rule.js';
import type { ISurfaceDeclarationIndex } from './interfaces/i-surface-declaration-index.js';
import type { ISurfaceDifference } from './interfaces/i-surface-difference.js';
import type { IUndeclaredComponentCopies } from './interfaces/i-undeclared-component-copies.js';
import { checkStructuralChecklist } from './surface-checklist.ts';
import { classifySurfaceDifferences } from './surface-classifier.ts';
import { diffSurfaces } from './surface-diff.ts';
import { countUnionMembers } from './surface-rule-conditions.ts';

/** The two sides of the diff fixture. */
const fixtureDirectory = join(import.meta.dirname, '..', 'fixtures', 'parity-surface-diff');

/** The reference side's surface. */
const reference: ISdkSurface = extractSurface(join(fixtureDirectory, 'reference', 'index.d.ts'));

/** The generated side's surface. */
const generated: ISdkSurface = extractSurface(join(fixtureDirectory, 'generated', 'index.d.ts'));

/** No undeclared-component copies, for the rows that do not test them. */
const noCopies: IUndeclaredComponentCopies = { roots: new Set(), holders: new Set() };

/** No export paths, for the rows that do not read declarations. */
const noDeclarations: ISurfaceDeclarationIndex = { reference: new Map(), generated: new Map() };

/**
 * Builds a difference row for a rule to match.
 *
 * @param symbol - the row's symbol.
 * @param aspect - its aspect.
 * @param module - its module.
 * @returns the row.
 */
function toDifference(
  symbol: string,
  aspect: SurfaceDifferenceAspect,
  module: string | null,
): ISurfaceDifference {
  return { symbol, aspect, reference: 'present', generated: null, module };
}

describe('surface diff', () => {
  it('reports each known difference once, and none for equal types printed differently', () => {
    expect(diffSurfaces(reference, generated)).toEqual([
      {
        symbol: 'Item#limit',
        aspect: SurfaceDifferenceAspect.memberOptional,
        reference: 'true',
        generated: 'false',
        module: 'index',
      },
      {
        symbol: 'Item#owner',
        aspect: SurfaceDifferenceAspect.memberNullable,
        reference: 'null',
        generated: 'neither',
        module: 'index',
      },
      {
        symbol: 'Items#list',
        aspect: SurfaceDifferenceAspect.member,
        reference: 'method',
        generated: null,
        module: 'index',
      },
      {
        symbol: 'Items#stream',
        aspect: SurfaceDifferenceAspect.memberSignatures,
        reference: '(string) => Promise<Item>; (string, boolean) => Promise<string>',
        generated: '(string) => Promise<Item>; (string, boolean) => Promise<number>',
        module: 'index',
      },
      {
        symbol: 'Removed',
        aspect: SurfaceDifferenceAspect.export,
        reference: 'interface',
        generated: null,
        module: 'index',
      },
      {
        symbol: 'Thing',
        aspect: SurfaceDifferenceAspect.typeOnly,
        reference: 'value',
        generated: 'type',
        module: 'index',
      },
      {
        symbol: 'items.list',
        aspect: SurfaceDifferenceAspect.resourceMethod,
        reference: '(?RequestOptions) => Promise<Array<Item>>',
        generated: null,
        module: null,
      },
      {
        symbol: 'items.stream',
        aspect: SurfaceDifferenceAspect.resourceSignatures,
        reference: '(string) => Promise<Item>; (string, boolean) => Promise<string>',
        generated: '(string) => Promise<Item>; (string, boolean) => Promise<number>',
        module: null,
      },
    ]);
  });

  it('reports no difference between a surface and itself', () => {
    expect(diffSurfaces(reference, reference)).toEqual([]);
  });

  it('reports a file present on one side only', () => {
    const rows = diffSurfaces(
      { ...reference, files: ['a', 'b'] },
      { ...reference, files: ['b', 'c'] },
    );
    expect(rows.map((row) => [row.symbol, row.reference, row.generated])).toEqual([
      ['a', 'a', null],
      ['c', null, 'c'],
    ]);
  });
});

describe('surface classifier', () => {
  const rules: readonly ISurfaceClassificationRule[] = [
    { id: 'none', differenceClass: SurfaceDifferenceClass.fix, reason: 'no condition', owner: 'x' },
    {
      id: 'lib',
      differenceClass: SurfaceDifferenceClass.phase2,
      reason: 'hand-written',
      owner: 'F37',
      modulePattern: /^lib\//,
    },
    {
      id: 'names',
      differenceClass: SurfaceDifferenceClass.configInput,
      reason: 'needs the real config',
      owner: 'phase 2',
      aspects: [SurfaceDifferenceAspect.export],
      isApiMdNameWithoutComponent: true,
    },
    {
      id: 'paging',
      differenceClass: SurfaceDifferenceClass.fix,
      reason: 'pages',
      owner: 'Task 223',
      valuePattern: /^present$/,
      symbolPattern: /\.list$/,
    },
  ];

  it('gives each row its first matching rule, a rule needing all its conditions', () => {
    const rows = classifySurfaceDifferences(
      [
        toDifference('Parsed', SurfaceDifferenceAspect.export, 'lib/parser'),
        toDifference(
          'Anthropic.MessageParam',
          SurfaceDifferenceAspect.export,
          'resources/messages',
        ),
        toDifference(
          'Anthropic.MessageParam#role',
          SurfaceDifferenceAspect.member,
          'resources/messages',
        ),
        toDifference('models.list', SurfaceDifferenceAspect.resourceMethod, null),
      ],
      rules,
      {
        namesWithoutComponent: new Set(['MessageParam']),
        generatedNames: new Set(),
        undeclaredComponentCopies: noCopies,
        declarationsByPath: noDeclarations,
      },
    );
    expect(rows.map((row) => [row.symbol, row.ruleId, row.differenceClass])).toEqual([
      ['Parsed', 'lib', SurfaceDifferenceClass.phase2],
      ['Anthropic.MessageParam', 'names', SurfaceDifferenceClass.configInput],
      ['Anthropic.MessageParam#role', null, null],
      ['models.list', 'paging', SurfaceDifferenceClass.fix],
    ]);
  });

  it('classes an api.md name as config input only when the generated SDK has it nowhere', () => {
    const generatedOnly: ISurfaceDifference = {
      ...toDifference(
        'Anthropic.Params.Tool',
        SurfaceDifferenceAspect.export,
        'resources/messages',
      ),
      reference: null,
      generated: 'interface',
    };
    const copiedElsewhere = toDifference(
      'Anthropic.Messages.Tool',
      SurfaceDifferenceAspect.export,
      'resources/messages',
    );
    const rows = classifySurfaceDifferences([generatedOnly, copiedElsewhere], rules, {
      namesWithoutComponent: new Set(['Tool']),
      generatedNames: new Set(['Tool']),
      undeclaredComponentCopies: noCopies,
      declarationsByPath: noDeclarations,
    });
    expect(rows.map((row) => row.ruleId)).toEqual([null, null]);
  });
});

describe('surface classification by side', () => {
  it('matches a rule with a side only on rows whose values sit on that side', () => {
    const generatedOnlyRule: ISurfaceClassificationRule = {
      id: 'generated-only',
      differenceClass: SurfaceDifferenceClass.phase2,
      reason: 'generated only',
      owner: 'F7',
      symbolPattern: /^Parent\./,
      side: SurfaceDifferenceSide.generatedOnly,
    };
    const rows = classifySurfaceDifferences(
      [
        { ...toDifference('Parent.Missing', SurfaceDifferenceAspect.export, null) },
        {
          symbol: 'Parent.Extra',
          aspect: SurfaceDifferenceAspect.export,
          reference: null,
          generated: 'interface',
          module: null,
        },
        {
          symbol: 'Parent.Changed',
          aspect: SurfaceDifferenceAspect.kinds,
          reference: 'interface',
          generated: 'interface namespace',
          module: null,
        },
      ],
      [generatedOnlyRule, { ...generatedOnlyRule, id: 'both', side: SurfaceDifferenceSide.both }],
      {
        namesWithoutComponent: new Set(),
        generatedNames: new Set(),
        undeclaredComponentCopies: noCopies,
        declarationsByPath: noDeclarations,
      },
    );
    expect(rows.map((row) => [row.symbol, row.ruleId])).toEqual([
      ['Parent.Missing', null],
      ['Parent.Extra', 'generated-only'],
      ['Parent.Changed', 'both'],
    ]);
  });
});

describe('surface classification by whole cause (223d fix round)', () => {
  const base: ISurfaceClassificationRule = {
    id: 'reading',
    differenceClass: SurfaceDifferenceClass.phase2,
    reason: 'a path reading',
    owner: 'test',
    aspects: [SurfaceDifferenceAspect.resourceSignatures],
  };
  const context = {
    namesWithoutComponent: new Set<string>(),
    generatedNames: new Set<string>(),
    undeclaredComponentCopies: noCopies,
    declarationsByPath: noDeclarations,
  };
  const toRow = (
    symbol: string,
    aspect: SurfaceDifferenceAspect,
    reference: string | null,
    generated: string | null,
  ): ISurfaceDifference => ({ symbol, aspect, reference, generated, module: null });
  const classify = (
    rule: ISurfaceClassificationRule,
    rows: readonly ISurfaceDifference[],
  ): Array<string | null> =>
    classifySurfaceDifferences(rows, [rule], context).map((row) => row.ruleId);

  it('takes a row its rewrites make equal, and leaves one with any other difference', () => {
    const rule = {
      ...base,
      causeRewrites: [{ pattern: /\bAnthropic\.(?:[A-Z]\w*\.)*/g, replacement: '' }],
    };
    const signature =
      '(string, ?Anthropic.ModelRetrieveParams | null, ?RequestOptions) => APIPromise<ModelInfo>';
    const sameOnceRead = signature.replace('Anthropic.', '');
    const dropped = '(string, ?RequestOptions) => APIPromise<ModelInfo>';

    expect(
      classify(rule, [
        toRow(
          'models.retrieve',
          SurfaceDifferenceAspect.resourceSignatures,
          signature,
          sameOnceRead,
        ),
        toRow('models.retrieve', SurfaceDifferenceAspect.resourceSignatures, signature, dropped),
      ]),
    ).toEqual(['reading', null]);
  });

  it('matches an alternative only with its own aspect and side', () => {
    const rule = {
      ...base,
      aspects: undefined,
      alternatives: [
        { aspects: [SurfaceDifferenceAspect.export], side: SurfaceDifferenceSide.generatedOnly },
        { aspects: [SurfaceDifferenceAspect.memberSignatures], side: SurfaceDifferenceSide.both },
      ],
    };

    expect(
      classify(rule, [
        toRow('A.B', SurfaceDifferenceAspect.export, null, 'interface'),
        toRow('A.B', SurfaceDifferenceAspect.export, 'interface', null),
        toRow('A#list', SurfaceDifferenceAspect.memberSignatures, '() => X', '() => Y'),
        toRow('A#list', SurfaceDifferenceAspect.member, 'method', null),
      ]),
    ).toEqual(['reading', null, 'reading', null]);
  });

  it('takes a type row only when both sides list as many union members', () => {
    const rule = { ...base, aspects: [SurfaceDifferenceAspect.type], hasEqualVariantCount: true };

    expect(
      classify(rule, [
        toRow('A', SurfaceDifferenceAspect.type, 'B | C', 'A.B | A.C'),
        toRow('A', SurfaceDifferenceAspect.type, 'B | C', 'A.B'),
      ]),
    ).toEqual(['reading', null]);
    expect(countUnionMembers('(x: A | B) => C | Array<D | E>')).toBe(2);
  });
});

describe('structural checklist', () => {
  it('holds a row where the generated SDK meets it wherever the reference does', () => {
    const rows = checkStructuralChecklist(reference, generated, []);
    expect(rows.map((row) => [row.item, row.holds])).toEqual([
      [SurfaceChecklistItem.layout, true],
      [SurfaceChecklistItem.client, true],
      [SurfaceChecklistItem.errorClasses, true],
      [SurfaceChecklistItem.paging, true],
      [SurfaceChecklistItem.rawResponse, true],
      [SurfaceChecklistItem.requestOptions, false],
    ]);
    expect(rows[5]?.detail).toContain('short: items.list (missing), items.retrieve');
  });

  it('fails the client row for a surface with no default export, and the layout row for a fix file', () => {
    const withoutClient: ISdkSurface = {
      ...generated,
      exports: generated.exports.filter((entry) => entry.path !== 'default'),
    };
    const fileRow = {
      ...toDifference('internal/utils/path', SurfaceDifferenceAspect.file, 'internal/utils/path'),
      ruleId: 'runtime-files',
      differenceClass: SurfaceDifferenceClass.fix,
    };
    const rows = checkStructuralChecklist(reference, withoutClient, [fileRow]);
    expect(rows.filter((row) => !row.holds).map((row) => row.item)).toEqual([
      SurfaceChecklistItem.layout,
      SurfaceChecklistItem.client,
      SurfaceChecklistItem.requestOptions,
    ]);
  });

  it('fails a method row for a reference method the generated SDK lacks, unless its row is classed out of fix (223d fix round)', () => {
    const [dropped] = reference.resourceMethods;
    if (dropped === undefined) {
      throw new Error('the fixture has no resource method');
    }
    const withoutMethod: ISdkSurface = {
      ...reference,
      resourceMethods: reference.resourceMethods.filter((method) => method !== dropped),
    };
    const methodRow = (differenceClass: SurfaceDifferenceClass): IClassifiedSurfaceDifference => ({
      ...toDifference(dropped.path, SurfaceDifferenceAspect.resourceMethod, null),
      generated: null,
      ruleId: 'a-rule',
      differenceClass,
    });
    const failing = (rows: readonly ISurfaceChecklistRow[]): string[] =>
      rows.filter((row) => !row.holds).map((row) => row.detail);

    expect(failing(checkStructuralChecklist(reference, withoutMethod, []))).toEqual(
      expect.arrayContaining([expect.stringContaining(`${dropped.path} (missing)`)]),
    );
    expect(
      failing(
        checkStructuralChecklist(reference, withoutMethod, [
          methodRow(SurfaceDifferenceClass.phase2),
        ]),
      ),
    ).toEqual([]);
    expect(
      failing(
        checkStructuralChecklist(reference, withoutMethod, [methodRow(SurfaceDifferenceClass.fix)]),
      ),
    ).not.toEqual([]);
  });
});
