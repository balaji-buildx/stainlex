import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, parse, sep } from 'node:path';

import { DiagnosticSeverity, PipelineStoppedException } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createConfigModule } from '../config.module.js';
import { ConfigFileNotFoundException } from '../exceptions/config-file-not-found.exception.js';
import { OutputPathOverlapException } from '../exceptions/output-path-overlap.exception.js';
import { WorkspaceFileInvalidException } from '../exceptions/workspace-file-invalid.exception.js';

const discovery = createConfigModule(
  createSourcePositionsModule().yamlSourceService,
).workspaceDiscoveryService;
const temporaryRoots: string[] = [];

/**
 * Builds a throwaway directory tree.
 *
 * @param files - POSIX paths relative to the new root, mapped to their contents. A path ending in
 *   `/` is created as an empty directory, which is how a test plants a `.git` marker.
 * @returns the new root, an absolute OS path.
 */
function createTree(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'stainlex-discovery-'));
  temporaryRoots.push(root);
  for (const [relativePath, content] of Object.entries(files)) {
    const path = join(root, ...relativePath.split('/'));
    if (relativePath.endsWith('/')) {
      mkdirSync(path, { recursive: true });
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }
  return root;
}

/** Converts an OS path to the POSIX form discovery reports. */
function toPosixPath(path: string): string {
  return path.split(sep).join('/');
}

/** Runs a call that must throw, and returns what it threw. */
function captureError(call: () => void): Error {
  try {
    call();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
  }
  throw new Error('Expected the call to throw an Error.');
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true });
  }
});

describe('WorkspaceDiscoveryService', () => {
  it('finds .stainless/workspace.json two levels up and resolves openapi_spec relative to it', () => {
    const root = createTree({
      '.git/': '',
      '.stainless/workspace.json': JSON.stringify({
        project: 'acme',
        openapi_spec: '../api/openapi.yml',
        stainless_config: '../stainless.yml',
        targets: { typescript: { output_path: '../sdks/typescript' } },
      }),
      'packages/app/': '',
    });

    const workspace = discovery.discover(join(root, 'packages', 'app'), null, []);

    expect(workspace).toEqual({
      rootDirectory: toPosixPath(root),
      specPaths: [`${toPosixPath(root)}/api/openapi.yml`],
      configPath: `${toPosixPath(root)}/stainless.yml`,
      targetOutputPaths: [
        { target: 'typescript', outputPath: `${toPosixPath(root)}/sdks/typescript` },
      ],
    });
  });

  it('stops discovery at the first directory containing .git', () => {
    const root = createTree({
      '.stainless/workspace.json': JSON.stringify({ openapi_spec: 'outer.yml' }),
      'inner/.git/': '',
      'inner/app/stainless.yml': 'organization:\n  name: acme\n',
    });
    const start = join(root, 'inner', 'app');

    const workspace = discovery.discover(start, null, []);

    expect(workspace).toEqual({
      rootDirectory: toPosixPath(start),
      specPaths: [],
      configPath: `${toPosixPath(start)}/stainless.yml`,
      targetOutputPaths: [],
    });
  });

  it('stainlex.yml beside stainless.yml raises Migration/AmbiguousConfigFile and throws PipelineStoppedException', () => {
    const root = createTree({ '.git/': '', 'stainlex.yml': '', 'stainless.yml': '' });

    const raised = captureError(() => discovery.discover(root, null, []));

    expect(raised).toBeInstanceOf(PipelineStoppedException);
    if (raised instanceof PipelineStoppedException) {
      expect(raised.diagnostic.code).toBe('Migration/AmbiguousConfigFile');
      expect(raised.diagnostic.severity).toBe(DiagnosticSeverity.fatal);
      expect(raised.diagnostic.message).toContain('stainless.yml, stainlex.yml');
    }
  });

  it('finds a *.stainless.yml and openapi.yml in the current directory when there is no workspace file', () => {
    const root = createTree({ '.git/': '', 'acme.stainless.yml': '', 'openapi.yml': '' });

    const workspace = discovery.discover(root, null, []);

    expect(workspace.configPath).toBe(`${toPosixPath(root)}/acme.stainless.yml`);
    expect(workspace.specPaths).toEqual([`${toPosixPath(root)}/openapi.yml`]);
  });

  it('lets an explicit config and spec win over the workspace file', () => {
    const root = createTree({
      '.git/': '',
      'stainless-workspace.json': JSON.stringify({
        openapi_spec: 'from-workspace.yml',
        stainless_config: 'from-workspace.stainless.yml',
      }),
    });

    const workspace = discovery.discover(root, 'chosen.yml', ['specs/a.yml', 'specs/b.yml']);

    expect(workspace).toMatchObject({
      configPath: `${toPosixPath(root)}/chosen.yml`,
      specPaths: [`${toPosixPath(root)}/specs/a.yml`, `${toPosixPath(root)}/specs/b.yml`],
    });
  });

  it('reads the legacy stainless-workspace.json relative to its own directory', () => {
    const root = createTree({
      '.git/': '',
      'stainless-workspace.json': JSON.stringify({ stainless_config: 'config/stainless.yml' }),
      'sub/': '',
    });

    const workspace = discovery.discover(join(root, 'sub'), null, []);

    expect(workspace.rootDirectory).toBe(toPosixPath(root));
    expect(workspace.configPath).toBe(`${toPosixPath(root)}/config/stainless.yml`);
  });

  it('throws ConfigFileNotFoundException when no config file can be found', () => {
    const root = createTree({ '.git/': '' });

    expect(() => discovery.discover(root, null, [])).toThrow(ConfigFileNotFoundException);
  });

  it('throws WorkspaceFileInvalidException for a workspace file of the wrong shape', () => {
    const root = createTree({
      '.git/': '',
      '.stainless/workspace.json': JSON.stringify({ openapi_spec: 5 }),
    });

    expect(() => discovery.discover(root, null, [])).toThrow(WorkspaceFileInvalidException);
  });

  it.each([
    ['openapi_spec', { openapi_spec: null }],
    ['stainless_config', { stainless_config: null }],
    ['project', { project: null }],
    ['targets', { targets: null }],
    ['a target entry', { targets: { typescript: null } }],
    ['output_path', { targets: { typescript: { output_path: null } } }],
  ])('throws WorkspaceFileInvalidException for a null %s', (_key, workspaceFile) => {
    const root = createTree({
      '.git/': '',
      'stainless.yml': '',
      '.stainless/workspace.json': JSON.stringify(workspaceFile),
    });

    expect(() => discovery.discover(root, null, [])).toThrow(WorkspaceFileInvalidException);
  });

  it('throws WorkspaceFileInvalidException, not an internal fault, when the workspace file is a directory', () => {
    const root = createTree({ '.git/': '', '.stainless/workspace.json/': '' });

    const raised = captureError(() => discovery.discover(root, null, []));

    expect(raised).toBeInstanceOf(WorkspaceFileInvalidException);
    expect(raised.message).toMatch(/cannot be read \(EISDIR/);
  });

  it('throws WorkspaceFileInvalidException at the position of a malformed workspace file', () => {
    const root = createTree({ '.git/': '', 'stainless-workspace.json': '{\n  "project": [\n' });

    const raised = captureError(() => discovery.discover(root, null, []));

    expect(raised).toBeInstanceOf(WorkspaceFileInvalidException);
    expect(raised.message).toContain(`${toPosixPath(root)}/stainless-workspace.json:`);
  });
});

describe('WorkspaceDiscoveryService output path guard', () => {
  /**
   * Builds a project whose `.stainless/workspace.json` names one TypeScript output path, with the
   * spec under `api/`.
   *
   * @param outputPath - the `output_path` as written, relative to `.stainless/`.
   * @returns the project root.
   */
  function createProject(outputPath: string): string {
    return createTree({
      '.git/': '',
      'stainless.yml': '',
      'api/openapi.yml': '',
      '.stainless/workspace.json': JSON.stringify({
        openapi_spec: '../api/openapi.yml',
        stainless_config: '../stainless.yml',
        targets: { typescript: { output_path: outputPath } },
      }),
    });
  }

  it('lets an output path inside the current directory and the home directory through', () => {
    const root = createProject('../sdks/typescript');

    expect(discovery.discover(root, null, []).targetOutputPaths).toEqual([
      { target: 'typescript', outputPath: `${toPosixPath(root)}/sdks/typescript` },
    ]);
  });

  it.each([
    ["'.', the workspace file's own directory", '.', 'api', "the workspace file's directory"],
    ["'..', the project holding the workspace file", '..', 'api', 'the current directory'],
    ['the directory holding the spec', '../api', '', 'the spec'],
    ['the current directory', '../sdks/typescript', 'sdks/typescript', 'the current directory'],
    ['a parent written with a detour', '../api/../../', '', 'the current directory'],
  ])('refuses %s with exit 2', (_label, outputPath, startDirectory, overlapped) => {
    const root = createProject(outputPath);
    mkdirSync(join(root, ...startDirectory.split('/')), { recursive: true });

    const raised = captureError(() =>
      discovery.discover(join(root, ...startDirectory.split('/')), null, []),
    );

    expect(raised).toBeInstanceOf(OutputPathOverlapException);
    expect(raised).toMatchObject({ code: 'outputPathOverlap', exitCode: 2, target: 'typescript' });
    expect(raised.message).toContain(`is or contains ${overlapped}`);
    expect(raised.message).toContain('empty or new directory');
  });

  it.each([
    ['the home directory', toPosixPath(homedir())],
    ['a filesystem root', toPosixPath(parse(tmpdir()).root)],
  ])('refuses %s', (overlapped, outputPath) => {
    const root = createProject(outputPath);

    expect(captureError(() => discovery.discover(root, null, [])).message).toContain(
      `is or contains ${overlapped}`,
    );
  });

  it('refuses with exit 2, not an internal fault, when a real path cannot be resolved', () => {
    const root = createProject('../sdks/typescript');
    const refusal = Object.assign(new Error('EACCES: permission denied, realpath'), {
      code: 'EACCES',
    });
    vi.spyOn(realpathSync, 'native').mockImplementation(() => {
      throw refusal;
    });

    try {
      const raised = captureError(() => discovery.discover(root, null, []));

      expect(raised).toBeInstanceOf(OutputPathOverlapException);
      expect(raised).toMatchObject({ exitCode: 2, target: 'typescript' });
      expect(raised.message).toContain('cannot be checked against');
      expect(raised.message).toContain('EACCES');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('compares real paths, so a link to the project is refused', () => {
    const root = createProject('../link-to-project');
    symlinkSync(root, join(root, 'link-to-project'), 'junction');

    expect(captureError(() => discovery.discover(root, null, []))).toBeInstanceOf(
      OutputPathOverlapException,
    );
  });

  it.runIf(process.platform === 'win32')('ignores case on Windows', () => {
    const root = createProject('../sdk');
    const outputPath = `${toPosixPath(root).toUpperCase()}/API`;
    writeFileSync(
      join(root, '.stainless', 'workspace.json'),
      JSON.stringify({
        openapi_spec: '../api/openapi.yml',
        stainless_config: '../stainless.yml',
        targets: { typescript: { output_path: outputPath } },
      }),
    );

    expect(captureError(() => discovery.discover(root, null, [])).message).toContain(
      'is or contains the spec',
    );
  });
});
