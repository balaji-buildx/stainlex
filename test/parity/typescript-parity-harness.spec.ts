import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { IScratchFile } from '@stainlex/surface';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { customCodeDirectories, overlayCustomCode } from './typescript-parity-run.js';
import { mapBaselinePackages } from './typescript-writer-check.js';

/**
 * Writes files below a directory, creating the directories between.
 *
 * @param directory - the root.
 * @param files - each file's text, by its path relative to the root.
 */
function writeTree(directory: string, files: Readonly<Record<string, string>>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  }
}

/** Where a check tsconfig keeps its path mappings. */
const pathsProperty: readonly string[] = ['compilerOptions', 'paths'];

/**
 * Parses a returned config.
 *
 * @param file - the config, or `undefined` when none came back.
 * @returns its JSON value.
 */
function parseConfig(file: IScratchFile | undefined): unknown {
  return JSON.parse(file?.bytes.toString('utf8') ?? '{}');
}

describe('the TypeScript parity harness', () => {
  let root = '';

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-parity-harness-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("lays the baseline's custom code over the new SDK, never over a file it already has", () => {
    const baseline = join(root, 'baseline');
    const head = join(root, 'head');
    writeTree(baseline, {
      'src/lib/push.ts': 'export const push = 1;\n',
      'src/helpers/beta/zod.ts': 'export const zod = 1;\n',
      'src/_vendor/parser.ts': 'export const parser = 1;\n',
      'src/tools/memory/node.ts': 'export const memory = 1;\n',
      'src/client.ts': 'export const baselineClient = 1;\n',
      'src/lib/shared.ts': 'export const fromBaseline = 1;\n',
    });
    writeTree(head, {
      'src/client.ts': 'export const headClient = 1;\n',
      'src/lib/shared.ts': 'export const fromHead = 1;\n',
    });

    const overlay = overlayCustomCode(baseline, head);

    expect(overlay).toEqual({
      directories: customCodeDirectories,
      laidFiles: [
        'src/_vendor/parser.ts',
        'src/helpers/beta/zod.ts',
        'src/lib/push.ts',
        'src/tools/memory/node.ts',
      ],
      collidingFiles: ['src/lib/shared.ts'],
    });
    expect(readFileSync(join(head, 'src/lib/push.ts'), 'utf8')).toBe('export const push = 1;\n');
    expect(readFileSync(join(head, 'src/lib/shared.ts'), 'utf8')).toBe(
      'export const fromHead = 1;\n',
    );
    expect(readFileSync(join(head, 'src/client.ts'), 'utf8')).toBe(
      'export const headClient = 1;\n',
    );
  });

  it("maps every other package to the baseline's toolchain behind the SDK's own mappings", () => {
    const sdkPath = join(root, 'sdk');
    const baselineModules = join(root, 'toolchain', 'node_modules');
    writeTree(sdkPath, {
      'tsconfig.json': JSON.stringify({
        compilerOptions: { paths: { 'acme/*': ['./src/*'], acme: ['./src/index.ts'] } },
      }),
    });
    const files = [
      { path: 'tsconfig.json', bytes: Buffer.from('{"compilerOptions":{"types":["jest"]}}') },
      { path: 'jest.config.json', bytes: Buffer.from('{}') },
    ];

    const [tsconfig, jestConfig] = mapBaselinePackages(files, sdkPath, baselineModules);

    expect(parseConfig(tsconfig)).toHaveProperty([...pathsProperty], {
      'acme/*': [join(sdkPath, 'src/*')],
      acme: [join(sdkPath, 'src/index.ts')],
      '*': [join(baselineModules, '*'), join(baselineModules, '@types', '*')],
    });
    expect(parseConfig(tsconfig)).toMatchObject({
      compilerOptions: { types: ['jest'] },
    });
    expect(jestConfig).toEqual(files[1]);
  });

  it("keeps the writer's own path mappings when its check tsconfig carries them", () => {
    const sdkPath = join(root, 'sdk');
    const baselineModules = join(root, 'toolchain', 'node_modules');
    const ownPaths = { acme: ['/abs/src/index.ts'] };
    const files = [
      {
        path: 'tsconfig.json',
        bytes: Buffer.from(JSON.stringify({ compilerOptions: { paths: ownPaths } })),
      },
    ];

    const [tsconfig] = mapBaselinePackages(files, sdkPath, baselineModules);

    expect(parseConfig(tsconfig)).toHaveProperty([...pathsProperty], {
      ...ownPaths,
      '*': [join(baselineModules, '*'), join(baselineModules, '@types', '*')],
    });
  });
  it("task ants5: maps a toolchain package's typesVersions subpaths, as a node_modules lookup reads them", () => {
    const sdkPath = join(root, 'sdk');
    const baselineModules = join(root, 'toolchain', 'node_modules');
    writeTree(baselineModules, {
      '@modelcontextprotocol/sdk/package.json': JSON.stringify({
        typesVersions: { '*': { '*': ['./dist/esm/*'] } },
      }),
      'zod/package.json': JSON.stringify({ types: './index.d.ts' }),
    });
    const files = [
      {
        path: 'tsconfig.json',
        bytes: Buffer.from(JSON.stringify({ compilerOptions: { paths: { acme: ['/abs/src'] } } })),
      },
    ];

    const [tsconfig] = mapBaselinePackages(files, sdkPath, baselineModules);

    expect(parseConfig(tsconfig)).toHaveProperty([...pathsProperty], {
      acme: ['/abs/src'],
      '@modelcontextprotocol/sdk/*': [
        join(baselineModules, '@modelcontextprotocol/sdk', 'dist/esm/*'),
      ],
      '*': [join(baselineModules, '*'), join(baselineModules, '@types', '*')],
    });
  });
  it("task ants5 fix round 1: reads a pnpm-linked package, keeps the SDK's own mappings and skips a malformed typesVersions", () => {
    const sdkPath = join(root, 'sdk');
    const store = join(root, 'store');
    const baselineModules = join(root, 'toolchain', 'node_modules');
    writeTree(store, {
      'linked/package.json': JSON.stringify({ typesVersions: { '*': { '*': ['./types/*'] } } }),
    });
    writeTree(baselineModules, {
      'acme/package.json': JSON.stringify({ typesVersions: { '*': { '*': ['./dist/*'] } } }),
      'broken/package.json': JSON.stringify({ typesVersions: { '*': { '*': './dist/*' } } }),
    });
    symlinkSync(join(store, 'linked'), join(baselineModules, 'linked'), 'junction');
    const ownPaths = { 'acme/*': ['/abs/src/*'] };
    const files = [
      {
        path: 'tsconfig.json',
        bytes: Buffer.from(JSON.stringify({ compilerOptions: { paths: ownPaths } })),
      },
    ];

    const [tsconfig] = mapBaselinePackages(files, sdkPath, baselineModules);

    expect(parseConfig(tsconfig)).toHaveProperty([...pathsProperty], {
      'acme/*': ['/abs/src/*'],
      'linked/*': [join(baselineModules, 'linked', 'types/*')],
      '*': [join(baselineModules, '*'), join(baselineModules, '@types', '*')],
    });
  });
});
