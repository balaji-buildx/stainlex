import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { IToolchain } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import { SurfaceChangeKind } from '../enums/surface-change-kind.enum.js';
import type { IBreakingClassification } from '../interfaces/i-breaking-classification.js';
import { BreakingClassifierService } from './breaking-classifier.service.js';
import { GoCompatibilityRules } from './go.compatibility-rules.js';
import { GoSurfaceReader } from './go.surface-reader.js';
import { RecordingProcessRunner } from './recording-process-runner.spec-support.js';
import { SurfaceDiffService } from './surface-diff.service.js';

const fixtures = join(import.meta.dirname, '..', '..', '..', '..', 'test', 'fixtures', 'surface');
const toolchain: IToolchain = { resolve: () => 'go' };
const reader = new GoSurfaceReader(toolchain, new RecordingProcessRunner());
const classifier = new BreakingClassifierService(new SurfaceDiffService(), [
  new GoCompatibilityRules(),
]);

let classification: IBreakingClassification;

/**
 * Finds the verdict of the change at one path.
 *
 * @param path - the changed symbol's path.
 * @returns its verdict, or `undefined` when the diff holds no change there.
 */
function verdictAt(path: string): CompatibilityVerdict | undefined {
  return classification.changes.find(({ change }) => change.path === path)?.verdict;
}

beforeAll(async () => {
  const base = await reader.read(join(fixtures, 'go-rules', 'base'));
  const head = await reader.read(join(fixtures, 'go-rules', 'head'));
  classification = classifier.classify(base, head);
}, 600_000);

describe('GoCompatibilityRules on the go-rules fixtures read by the Go reader', () => {
  it('judges a method added to a sealed interface additive', () => {
    expect(verdictAt('SealedService#Extra')).toBe(CompatibilityVerdict.additive);
  });

  it('judges a method added to an open interface breaking', () => {
    expect(verdictAt('OpenService#Stop')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a method added to a struct additive', () => {
    expect(verdictAt('Widget#Describe')).toBe(CompatibilityVerdict.additive);
  });

  it('judges a new param.Opt field additive', () => {
    expect(verdictAt('Widget#Note')).toBe(CompatibilityVerdict.additive);
  });

  it('judges a new required field of a params struct breaking (ON-34)', () => {
    expect(verdictAt('Widget#Code')).toBe(CompatibilityVerdict.breaking);
    expect(verdictAt('V1Params#Org')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a new required field of a response struct additive (ON-34, over the brief)', () => {
    expect(verdictAt('Report#Score')).toBe(CompatibilityVerdict.additive);
  });

  it('judges a removed field breaking', () => {
    const removed = classification.changes.find(({ change }) => change.path === 'Widget#Gone');

    expect(removed?.change.kind).toBe(SurfaceChangeKind.removed);
    expect(removed?.verdict).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a changed field type breaking', () => {
    expect(verdictAt('Widget#Size')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a param.Opt[T] field changed to T breaking', () => {
    expect(verdictAt('Widget#Label')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a changed parameter type breaking and a renamed parameter neutral', () => {
    expect(verdictAt('Fetch')).toBe(CompatibilityVerdict.breaking);
    expect(verdictAt('Rename')).toBe(CompatibilityVerdict.neutral);
  });

  it('judges a new function additive and a changed constant value breaking', () => {
    expect(verdictAt('Create')).toBe(CompatibilityVerdict.additive);
    expect(verdictAt('LimitMax')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a sealed interface made open additive, and an open one made sealed breaking', () => {
    expect(verdictAt('WasSealed')).toBe(CompatibilityVerdict.additive);
    expect(verdictAt('WasOpen')).toBe(CompatibilityVerdict.breaking);
  });

  it('marks the classification breaking', () => {
    expect(classification.isBreaking).toBe(true);
  });
});

const referenceCache = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'reference',
  '.cache',
);

/** One field inserted at the top of a real struct of a pinned SDK. */
interface IAddedFieldCase {
  /** The SDK's directory in the reference cache. */
  cacheDirectory: string;
  /** The Go file that declares the struct, relative to the SDK. */
  file: string;
  /** The struct's name. */
  structName: string;
  /** The field's declaration, starting with its name. */
  fieldLine: string;
}

/** The temporary directories holding the SDK copies, removed after the run. */
const copyRoots: string[] = [];

afterAll(() => {
  for (const root of copyRoots) {
    rmSync(root, { recursive: true, force: true });
  }
});

/**
 * Copies a pinned SDK and inserts one field as the first of a struct, the way a regeneration adds one.
 *
 * @param added - the field and where it goes.
 * @returns the copy's directory.
 */
function copyWithField(added: IAddedFieldCase): string {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-go-rules-'));
  copyRoots.push(root);
  const copy = join(root, 'sdk');
  cpSync(join(referenceCache, added.cacheDirectory), copy, { recursive: true });
  const path = join(copy, added.file);
  const header = `type ${added.structName} struct {\n`;
  const source = readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
  writeFileSync(path, source.replace(header, `${header}\t${added.fieldLine}\n`));
  return copy;
}

/**
 * Classifies a pinned SDK against a copy of it with one field added,.
 *
 * @param added - the field and where it goes.
 * @returns the verdict of the added field.
 */
async function classifyAddedField(
  added: IAddedFieldCase,
): Promise<CompatibilityVerdict | undefined> {
  const base = await reader.read(join(referenceCache, added.cacheDirectory));
  const head = await reader.read(copyWithField(added));
  const fieldPath = `${added.structName}#${added.fieldLine.split(' ')[0]}`;
  return classifier.classify(base, head).changes.find(({ change }) => change.path === fieldPath)
    ?.verdict;
}

const knock = 'knock-go-1.5.0-source';
const hypeman = 'hypeman-go-0.21.0-source';
const responseFields: IAddedFieldCase[] = [
  {
    cacheDirectory: knock,
    file: 'audience.go',
    structName: 'AudienceMember',
    fieldLine: 'Zzz string `json:"zzz,required"`',
  },
  {
    cacheDirectory: hypeman,
    file: 'instance.go',
    structName: 'Instance',
    fieldLine: 'Zzz string `json:"zzz" api:"required"`',
  },
];
const paramsFields: IAddedFieldCase[] = [
  {
    cacheDirectory: knock,
    file: 'audience.go',
    structName: 'AudienceAddMembersParams',
    fieldLine: 'Zzz param.Field[string] `json:"zzz,required"`',
  },
  {
    cacheDirectory: hypeman,
    file: 'instance.go',
    structName: 'InstanceLogsParams',
    fieldLine: 'Zzz string `query:"zzz"`',
  },
  {
    cacheDirectory: hypeman,
    file: 'instance.go',
    structName: 'InstanceLogsParams',
    fieldLine: 'Yyy param.Opt[bool] `query:"yyy,omitzero" json:"-"`',
  },
];

describe('GoCompatibilityRules on the pinned reference SDKs with one field appended (ON-34)', () => {
  it('judges a field of a real response struct additive', async () => {
    expect(await Promise.all(responseFields.map(classifyAddedField))).toEqual([
      CompatibilityVerdict.additive,
      CompatibilityVerdict.additive,
    ]);
  }, 600_000);

  it('judges a required field of a real params struct breaking, an optional one additive', async () => {
    expect(await Promise.all(paramsFields.map(classifyAddedField))).toEqual([
      CompatibilityVerdict.breaking,
      CompatibilityVerdict.breaking,
      CompatibilityVerdict.additive,
    ]);
  }, 600_000);

  it.each([knock, hypeman])(
    'finds no change when %s is classified against itself',
    async (cache) => {
      const surface = await reader.read(join(referenceCache, cache));

      expect(classifier.classify(surface, surface).changes).toEqual([]);
    },
    600_000,
  );
});
