import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { IStainlessConfig } from '@stainlex/config';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { createTypeScriptWriter } from '../../../targets/typescript/src/test-support/sdk-pipeline.spec-support.js';
import { createStubLanguageProfile } from '../../../writer-kit/src/services/language-profile.spec-support.js';
import type { IBreakingChangeWorkflowDocument } from '../interfaces/i-breaking-change-workflow-document.js';
import { loadAcmeFixture } from './acme-fixture.spec-support.js';
import { BreakingChangeWorkflowService } from './breaking-change-workflow.service.js';

const acmeFixture = await loadAcmeFixture();
const { model } = acmeFixture;
const workflowPath = '.github/workflows/detect-breaking-changes.yml';
const scriptPath = 'scripts/detect-breaking-changes';
const typescriptCompiler = fileURLToPath(
  new URL('../../../../node_modules/typescript/bin/tsc', import.meta.url),
).replaceAll('\\', '/');

/**
 * Builds a config that is the fixture's with `codeflow.detect_breaking_changes` set.
 *
 * @param detect - the key's value, or `undefined` for no `codeflow` section.
 */
function configWith(detect?: boolean): IStainlessConfig {
  return {
    ...acmeFixture.config,
    ...(detect === undefined ? {} : { codeflow: { detect_breaking_changes: detect } }),
  };
}

/**
 * Finds one built file's text.
 *
 * @param files - the built files.
 * @param path - the file's path.
 */
function contentAt(files: readonly IOutputFile[], path: string): string {
  const file = files.find((candidate) => candidate.path === path);
  if (file === undefined) {
    throw new Error(`${path} was not built`);
  }
  return file.content;
}

/**
 * Builds the files of one target with the key on.
 *
 * @param target - the writer's target name.
 */
function buildFor(target: string): readonly IOutputFile[] {
  const profile =
    target === 'typescript'
      ? createTypeScriptWriter().languageProfile
      : createStubLanguageProfile(target);
  return new BreakingChangeWorkflowService(profile).build(model, configWith(true));
}

/**
 * Parses the workflow of one target.
 *
 * @param target - the writer's target name.
 */
function parseWorkflow(target: string): IBreakingChangeWorkflowDocument {
  // The text is the service's own output, so its parsed shape is the document type.
  return parse(contentAt(buildFor(target), workflowPath)) as IBreakingChangeWorkflowDocument;
}

/**
 * Runs git in a directory with a fixed identity and no CRLF conversion.
 *
 * @param cwd - the repository.
 * @param args - the git arguments.
 * @returns git's trimmed output.
 */
function git(cwd: string, ...args: string[]): string {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
  return execFileSync('git', [...identity, '-c', 'core.autocrlf=false', ...args], {
    cwd,
    encoding: 'utf8',
  }).trim();
}

describe('BreakingChangeWorkflowService', () => {
  const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-breaking-workflow-'));

  afterAll(() => {
    rmSync(temporaryRoot, { recursive: true, force: true });
  });

  it.each([[undefined], [false]])('writes neither file when the key is %s', (detect) => {
    const service = new BreakingChangeWorkflowService(createTypeScriptWriter().languageProfile);

    expect(service.build(model, configWith(detect))).toEqual([]);
  });

  it('writes neither file for a target with no compile check', () => {
    expect(buildFor('java')).toEqual([]);
  });

  it('writes the observed job shape: pull requests into main and next, fetch depth, base SHA', () => {
    const workflow = parseWorkflow('typescript');
    const job = workflow.jobs.detect_breaking_changes;
    const text = contentAt(buildFor('typescript'), workflowPath);

    expect(buildFor('typescript').map((file) => file.path)).toEqual([workflowPath, scriptPath]);
    expect(workflow.on.pull_request.branches).toEqual(['main', 'next']);
    expect(Object.keys(workflow.jobs)).toEqual(['detect_breaking_changes']);
    expect(job?.name).toBe('detect-breaking-changes');
    expect(job?.steps.map((step) => step.uses)).toEqual([
      undefined,
      'actions/checkout@v6',
      'actions/setup-node@v3',
      undefined,
      undefined,
    ]);
    expect(text).toContain(`fetch-depth: \${{ env.FETCH_DEPTH }}`);
    expect(text).toContain('github.event.pull_request.commits }} + 1');
    expect(text).toContain(
      `bash ./scripts/detect-breaking-changes \${{ github.event.pull_request.base.sha }}`,
    );
  });

  it.each([
    ['typescript', 'actions/setup-node@v3'],
    ['python', 'astral-sh/setup-uv@v5'],
    ['go', 'actions/setup-go@v5'],
  ])('%s pins its setup action by the observed tag, never latest', (target, action) => {
    const uses = parseWorkflow(target).jobs.detect_breaking_changes?.steps.map((s) => s.uses);

    expect(uses).toContain(action);
    expect(contentAt(buildFor(target), workflowPath)).not.toMatch(/@latest|secrets\./u);
  });

  it('python pins uv to 0.10.2 and go reads go.mod', () => {
    expect(contentAt(buildFor('python'), workflowPath)).toContain("version: '0.10.2'");
    expect(contentAt(buildFor('go'), workflowPath)).toContain('go-version-file: ./go.mod');
  });

  it('restores each language tests from the base and runs its check', () => {
    expect(contentAt(buildFor('typescript'), scriptPath)).toContain("-- 'tests'");
    expect(contentAt(buildFor('python'), scriptPath)).toContain("-- 'tests/api_resources'");
    const goScript = contentAt(buildFor('go'), scriptPath);

    expect(goScript).toContain("-- '*_test.go'");
    expect(goScript).toContain("go test -run '^$' ./...");
  });

  it('is byte-identical across runs, LF only, with a final newline', () => {
    const first = buildFor('typescript');

    expect(buildFor('typescript')).toEqual(first);
    for (const file of first) {
      expect(file.content).not.toContain('\r');
      expect(file.content.endsWith('\n')).toBe(true);
    }
  });

  it('the script fails on a broken old test and passes on an added method, in the SDK toolchain', () => {
    const sdk = join(temporaryRoot, 'sdk');
    const write = (path: string, content: string): void => {
      mkdirSync(dirname(join(sdk, path)), { recursive: true });
      writeFileSync(join(sdk, path), content);
    };
    const tsconfig = {
      compilerOptions: { strict: true, noEmit: true, module: 'esnext', target: 'es2022' },
      include: ['src', 'tests'],
    };
    const createV1 = 'export function create(id: number): number {\n  return id;\n}\n';
    mkdirSync(sdk);
    git(sdk, 'init', '-q');
    write('tsconfig.json', JSON.stringify(tsconfig));
    write(
      'scripts/lint',
      `#!/usr/bin/env bash\nset -e\ncd "$(dirname "$0")/.."\nnode "${typescriptCompiler}" --noEmit -p tsconfig.json\n`,
    );
    write('src/index.ts', createV1);
    write('tests/create.test.ts', "import { create } from '../src/index';\n\ncreate(1);\n");
    write(scriptPath, contentAt(buildFor('typescript'), scriptPath));
    git(sdk, 'add', '-A');
    git(sdk, 'commit', '-q', '-m', 'base');
    const base = git(sdk, 'rev-parse', 'HEAD');
    const run = (): number | null =>
      spawnSync('bash', [scriptPath, base], { cwd: sdk, encoding: 'utf8' }).status;

    // The tests are deleted and a method added: the base's tests come back and still compile.
    rmSync(join(sdk, 'tests'), { recursive: true });
    write('src/index.ts', `${createV1}export const list = (): number[] => [];\n`);
    expect(run()).toBe(0);

    // A required parameter changes type and the tests are deleted: the restored test breaks.
    rmSync(join(sdk, 'tests'), { recursive: true });
    write('src/index.ts', 'export function create(id: string): string {\n  return id;\n}\n');
    expect(run()).not.toBe(0);
  });
});
