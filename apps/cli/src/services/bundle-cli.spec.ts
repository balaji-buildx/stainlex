import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stainlexVersion } from '@stainlex/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildCliBundle } from '../../tools/bundle-cli.mjs';
import { releaseDependencyNames } from '../constants/release-package.constant.js';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * Where the specs build: inside `apps/cli/release/`, so the bundle runs in place and its release
 * dependencies resolve from the checkout's `node_modules`, as they resolve beside an installed package.
 */
const releaseDirectory = fileURLToPath(new URL('../../release/', import.meta.url));

/**
 * Runs the bundle with Node.
 *
 * @param bundle - the bundle's path.
 * @param workingDirectory - where it runs.
 * @param args - the CLI's arguments.
 */
function runBundle(
  bundle: string,
  workingDirectory: string,
  ...args: string[]
): SpawnSyncReturns<string> {
  return spawnSync(process.execPath, [bundle, ...args], {
    cwd: workingDirectory,
    encoding: 'utf8',
  });
}

describe('bundle-cli', () => {
  let outDirectory: string;
  let bundle: string;

  beforeAll(async () => {
    mkdirSync(releaseDirectory, { recursive: true });
    outDirectory = mkdtempSync(join(releaseDirectory, '.spec-'));
    bundle = join(outDirectory, 'dist', 'stainlex.mjs');
    await buildCliBundle(outDirectory, releaseDependencyNames);
  }, 120_000);

  afterAll(() => {
    rmSync(outDirectory, { recursive: true, force: true });
  });

  it('writes one dist/stainlex.mjs with a node shebang', () => {
    const scripts = readdirSync(join(outDirectory, 'dist')).filter((name) =>
      /\.[cm]?js$/.test(name),
    );

    expect(scripts).toEqual(['stainlex.mjs']);
    expect(readFileSync(bundle, 'utf8').split('\n')[0]).toBe('#!/usr/bin/env node');
  });

  it('ships every asset path the CLI reads', () => {
    const shipped = [
      'ruff_wasm_bg.wasm',
      'web-tree-sitter.wasm',
      'tree/merge-grammars/tree-sitter-typescript.wasm',
      'tree/merge-grammars/tree-sitter-python.wasm',
      'tree/merge-grammars/tree-sitter-go.wasm',
      'tree/packages/monitor/sandbox/runscope-shim.ts',
      'tree/packages/monitor/sandbox/deno-ambient.d.ts',
      'tree/packages/monitor-runners/dist/runtime/aws-lambda/index.mjs',
      'tree/packages/monitor-runners/dist/runtime/cloudflare-workers/index.mjs',
      'tree/packages/conformance/scenarios',
      'tree/packages/conformance/fixtures',
      'tree/packages/surface/readers/read_surface.py',
      'tree/packages/targets/go/runtime',
      'tree/packages/targets/go/conformance/main.go',
      'tree/packages/targets/python/runtime',
      'tree/packages/targets/python/conformance/driver.py',
      'tree/packages/targets/typescript/runtime/src',
      'tree/packages/targets/typescript/conformance/src',
    ];
    const templates = join('packages', 'monitor', 'templates');

    expect(shipped.filter((path) => !existsSync(join(outDirectory, 'dist', path)))).toEqual([]);
    expect(readdirSync(join(outDirectory, 'dist', 'tree', templates))).toEqual(
      readdirSync(join(repositoryRoot, templates)),
    );
    expect(existsSync(join(outDirectory, 'dist', 'tree/packages/conformance/.fixtures'))).toBe(
      false,
    );
  });

  it('runs --version and monitor init --target github from the bundle', () => {
    const projectDirectory = mkdtempSync(join(tmpdir(), 'stainlex-cli-bundle-'));
    try {
      mkdirSync(join(projectDirectory, 'monitors'));
      const version = runBundle(bundle, projectDirectory, '--version');
      const init = runBundle(bundle, projectDirectory, 'monitor', 'init', '--target', 'github');

      expect(version.stderr).toBe('');
      expect(version.stdout.trim()).toBe(stainlexVersion);
      expect(init.status, init.stderr).toBe(0);
      expect(existsSync(join(projectDirectory, '.github/workflows/stainlex-monitor.yml'))).toBe(
        true,
      );
    } finally {
      rmSync(projectDirectory, { recursive: true, force: true });
    }
  });

  it('writes the same bundle bytes twice', async () => {
    const secondDirectory = mkdtempSync(join(releaseDirectory, '.spec-'));
    try {
      await buildCliBundle(secondDirectory, releaseDependencyNames);

      expect(
        readFileSync(join(secondDirectory, 'dist', 'stainlex.mjs')).equals(readFileSync(bundle)),
      ).toBe(true);
    } finally {
      rmSync(secondDirectory, { recursive: true, force: true });
    }
  }, 120_000);
});
