import { join } from 'node:path';

import type { IToolchain } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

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

  it('judges a new required field breaking (ON-29)', () => {
    expect(verdictAt('Widget#Code')).toBe(CompatibilityVerdict.breaking);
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
