import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import type { IChildProcessOutcome, IProcessRunner, IToolchain } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { pythonGoldenInterpreterVersion } from '../constants/python-golden-interpreter.constant.js';
import { CompatibilityVerdict } from '../enums/compatibility-verdict.enum.js';
import type { IBreakingClassification } from '../interfaces/i-breaking-classification.js';
import { BreakingClassifierService } from './breaking-classifier.service.js';
import { PythonCompatibilityRules } from './python.compatibility-rules.js';
import { PythonSurfaceReader } from './python.surface-reader.js';
import { SurfaceDiffService } from './surface-diff.service.js';

const fixtures = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'test',
  'fixtures',
  'surface',
  'python',
);

/** Runs each request with `spawnSync`; core's `ChildProcessService` is the production runner. */
class SpawnSyncProcessRunner implements IProcessRunner {
  run(request: Parameters<IProcessRunner['run']>[0]): Promise<IChildProcessOutcome> {
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      encoding: 'utf8',
      maxBuffer: request.outputLimitChars,
    });
    return Promise.resolve({
      exitCode: child.status,
      signal: child.signal,
      timedOut: false,
      spawnError: child.error?.message ?? null,
      stdout: child.stdout,
      stderr: child.stderr,
      output: child.stdout + child.stderr,
      outputHead: child.stdout + child.stderr,
      outputChars: child.stdout.length + child.stderr.length,
      isOutputCut: false,
    });
  }
}

/**
 * Finds the uv-managed CPython the surface goldens use (ON-31).
 *
 * @returns the interpreter's path.
 * @throws Error naming the uv command when that Python is not installed.
 */
function findGoldenInterpreter(): string {
  const found = spawnSync('uv', ['python', 'find', pythonGoldenInterpreterVersion, '--offline'], {
    encoding: 'utf8',
  });
  if (found.status !== 0) {
    throw new Error(
      `CPython ${pythonGoldenInterpreterVersion} is not installed. Run \`uv python install ${pythonGoldenInterpreterVersion}\` once (it needs the network).`,
    );
  }
  return found.stdout.trim();
}

const pythonExecutable = findGoldenInterpreter();
const toolchain: IToolchain = { resolve: () => pythonExecutable };
const reader = new PythonSurfaceReader(toolchain, new SpawnSyncProcessRunner());
const classifier = new BreakingClassifierService(new SurfaceDiffService(), [
  new PythonCompatibilityRules(),
]);

/**
 * Reads two fixture SDKs with one interpreter and classifies the head against the base.
 *
 * @param baseFixture - the base's directory name.
 * @param headFixture - the head's.
 * @returns the classification.
 */
async function classifyFixtures(
  baseFixture: string,
  headFixture: string,
): Promise<IBreakingClassification> {
  return classifier.classify(
    await reader.read(join(fixtures, baseFixture)),
    await reader.read(join(fixtures, headFixture)),
  );
}

/**
 * Finds the verdict of the change at one path.
 *
 * @param classification - a classification.
 * @param path - the symbol's path.
 * @returns its verdict, or `undefined` when no change has that path.
 */
function verdictAt(
  classification: IBreakingClassification,
  path: string,
): CompatibilityVerdict | undefined {
  return classification.changes.find(({ change }) => change.path === path)?.verdict;
}

describe('PythonCompatibilityRules on a one-function pair', () => {
  it('judges (a, b) to (a, *, b) breaking: only the `*` marker shows it', async () => {
    const classification = await classifyFixtures('signature-plain', 'signature-keyword-only');

    expect(verdictAt(classification, 'f')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges (a, b) to (a, b, /) breaking: only the `/` marker shows it', async () => {
    const classification = await classifyFixtures('signature-plain', 'signature-positional-only');

    expect(verdictAt(classification, 'f')).toBe(CompatibilityVerdict.breaking);
  });
});

describe('PythonCompatibilityRules on the compat-rules pair', () => {
  let classification: IBreakingClassification;

  beforeAll(async () => {
    classification = await classifyFixtures('compat-rules-base', 'compat-rules-head');
  });

  it('judges a renamed keyword breaking', () => {
    expect(verdictAt(classification, 'rename_keyword')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges an optional keyword additive and a required one breaking', () => {
    expect(verdictAt(classification, 'add_optional_keyword')).toBe(CompatibilityVerdict.additive);
    expect(verdictAt(classification, 'add_required_keyword')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a renamed positional-only parameter neutral and a removed parameter breaking', () => {
    expect(verdictAt(classification, 'rename_positional_only')).toBe(CompatibilityVerdict.neutral);
    expect(verdictAt(classification, 'remove_parameter')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges NotRequired made Required breaking', () => {
    expect(verdictAt(classification, 'Options#stream')).toBe(CompatibilityVerdict.breaking);
  });

  it('judges a removed Literal member breaking and an added one additive', () => {
    expect(verdictAt(classification, 'Shrink')).toBe(CompatibilityVerdict.breaking);
    expect(verdictAt(classification, 'Grow')).toBe(CompatibilityVerdict.additive);
  });

  it('judges a removed overload breaking, an added one additive, a reorder breaking', () => {
    expect(verdictAt(classification, 'remove_overload')).toBe(CompatibilityVerdict.breaking);
    expect(verdictAt(classification, 'add_overload')).toBe(CompatibilityVerdict.additive);
    expect(verdictAt(classification, 'reorder_overloads')).toBe(CompatibilityVerdict.breaking);
  });

  it('leaves every untouched symbol out of the changes', () => {
    expect(classification.isBreaking).toBe(true);
    expect(classification.changes.map(({ change }) => change.path)).not.toContain('Options');
  });
});
