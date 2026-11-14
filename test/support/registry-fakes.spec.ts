import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EnvService, ToolchainService } from '../../packages/core/src/index.js';
import { ToolchainKind } from '../../packages/writer-kit/src/index.js';

import { startFakeNpmRegistry } from './fake-npm-registry.mts';
import { startFakePypiIndex } from './fake-pypi-index.mts';
import { addGoModuleFromTag, startFakeGoProxy } from './go-proxy-from-tag.mts';
import type { IFakeRegistry } from './interfaces/i-registry-fakes.js';
import { runGit, runTool } from './registry-tool-runner.mts';
import { buildStoredZip } from './stored-zip.mts';

/**
 * M6 task 583: each registry fake is driven by the real client it stands in for (npm, uv, pip, go),
 * and each refuses a second publish of one version. They start real processes and wait on a clock, so
 * this spec runs in the serial `unit-process` project (conventions §6).
 */

const toolchain = new ToolchainService(new EnvService());
const stopFns: Array<() => Promise<void>> = [];
let workRoot = '';

/**
 * Tracks a started fake for `afterAll`.
 *
 * @param fake - the started fake.
 * @returns the same fake.
 */
function track<TFake extends IFakeRegistry>(fake: TFake): TFake {
  stopFns.push(() => fake.stop());
  return fake;
}

/**
 * Finds npm's CLI script beside the Node that runs the spec, so npm runs through `process.execPath`
 * with no shell: Windows installs `npm` as a `.cmd` file, which the process runner never starts.
 *
 * @returns the absolute path of `npm-cli.js`.
 */
function findNpmCli(): string {
  const nodeDirectory = dirname(process.execPath);
  const candidates = [
    join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(`npm-cli.js is in none of: ${candidates.join(', ')}`);
  }
  return found;
}

beforeAll(() => {
  workRoot = mkdtempSync(join(tmpdir(), 'stainlex-583-'));
});

afterAll(async () => {
  await Promise.all(stopFns.map((stop) => stop()));
  rmSync(workRoot, { recursive: true, force: true });
});

describe('fake npm registry', () => {
  it('takes `npm publish`, serves `npm view`, and refuses a second publish of one version', async () => {
    const registry = track(await startFakeNpmRegistry());
    const project = join(workRoot, 'npm-project');
    mkdirSync(project);
    writeFileSync(join(project, 'package.json'), '{"name":"@acme/widget","version":"1.0.0"}');
    const userconfig = join(workRoot, 'npmrc');
    writeFileSync(userconfig, `//127.0.0.1:${new URL(registry.origin).port}/:_authToken=secret\n`);
    const npm = (...args: string[]): ReturnType<typeof runTool> =>
      runTool(
        process.execPath,
        [findNpmCli(), ...args, '--registry', registry.origin, '--userconfig', userconfig],
        { cwd: project, environment: { npm_config_cache: join(workRoot, 'npm-cache') } },
      );

    await npm('publish', '--access', 'public');
    await npm('dist-tag', 'add', '@acme/widget@1.0.0', 'next');
    const view = await npm('view', '@acme/widget', 'dist-tags', '--json');

    expect(JSON.parse(view.stdout)).toEqual({ latest: '1.0.0', next: '1.0.0' });
    expect(registry.requests.some((r) => r.method === 'PUT' && r.path === '/@acme%2fwidget')).toBe(
      true,
    );
    expect(registry.requests.every((r) => r.authorization !== null || r.method === 'GET')).toBe(
      true,
    );
    await expect(npm('publish', '--access', 'public')).rejects.toThrow(/403|previously published/);
    expect(Object.keys(registry.readPackument('@acme/widget')?.versions ?? {})).toEqual(['1.0.0']);
  });
});

describe('fake PyPI index', () => {
  it('takes `uv publish`, serves `pip download`, and refuses a second upload of one file', async () => {
    const index = track(await startFakePypiIndex());
    const wheelName = 'acme_widget-1.0.0-py3-none-any.whl';
    const wheel = join(workRoot, wheelName);
    writeFileSync(
      wheel,
      buildStoredZip({
        'acme_widget/__init__.py': '',
        'acme_widget-1.0.0.dist-info/METADATA':
          'Metadata-Version: 2.1\nName: acme-widget\nVersion: 1.0.0\n',
        'acme_widget-1.0.0.dist-info/WHEEL':
          'Wheel-Version: 1.0\nGenerator: test\nRoot-Is-Purelib: true\nTag: py3-none-any\n',
        'acme_widget-1.0.0.dist-info/RECORD': '',
      }),
    );
    const uv = toolchain.resolve(ToolchainKind.uv);
    const publish = (): ReturnType<typeof runTool> =>
      runTool(
        uv,
        [
          'publish',
          '--publish-url',
          index.publishUrl,
          '--username',
          '__token__',
          '--password',
          'secret',
          wheel,
        ],
        { cwd: workRoot, environment: { UV_NO_CONFIG: '1' } },
      );

    await publish();
    const downloads = join(workRoot, 'downloads');
    await runTool(
      toolchain.resolve(ToolchainKind.python),
      [
        '-m',
        'pip',
        'download',
        '--no-deps',
        '--index-url',
        index.indexUrl,
        '-d',
        downloads,
        'acme-widget==1.0.0',
      ],
      {
        cwd: workRoot,
        environment: { PIP_CONFIG_FILE: 'nul', PIP_DISABLE_PIP_VERSION_CHECK: '1' },
      },
    );

    expect(readdirSync(downloads)).toEqual([wheelName]);
    expect(index.files.map((file) => file.fileName)).toEqual([wheelName]);
    expect(
      index.requests.some((r) => r.method === 'GET' && r.path === '/simple/acme-widget/'),
    ).toBe(true);
    await expect(publish()).rejects.toThrow(/already exists|400/i);
    expect(index.files).toHaveLength(1);
  });
});

describe('fake Go proxy from a tag', () => {
  it('serves a tagged module to `go get` and records the files it fetched', async () => {
    const modulePath = 'example.test/acme/widget';
    const source = join(workRoot, 'go-source');
    mkdirSync(source);
    writeFileSync(join(source, 'go.mod'), `module ${modulePath}\n\ngo 1.21\n`);
    writeFileSync(
      join(source, 'widget.go'),
      'package widget\n\n// Label names a widget.\nfunc Label() string { return "widget" }\n',
    );
    const identity = ['-c', 'user.name=test', '-c', 'user.email=a@b.test'];
    const git = (...args: string[]): ReturnType<typeof runGit> =>
      runGit(source, [...identity, ...args]);
    await git('init', '-q', '-b', 'main');
    await git('add', '-A');
    await git('commit', '-q', '-m', 'init');
    await git('tag', 'v1.0.0');
    const proxyRoot = join(workRoot, 'goproxy');
    await addGoModuleFromTag(proxyRoot, { repositoryDirectory: source, modulePath, tag: 'v1.0.0' });
    const proxy = track(await startFakeGoProxy(proxyRoot));
    const consumer = join(workRoot, 'go-consumer');
    mkdirSync(consumer);
    writeFileSync(join(consumer, 'go.mod'), 'module example.test/consumer\n\ngo 1.21\n');
    writeFileSync(
      join(consumer, 'main.go'),
      `package main\n\nimport (\n\t"fmt"\n\n\t"${modulePath}"\n)\n\nfunc main() { fmt.Println(widget.Label()) }\n`,
    );
    const go = toolchain.resolve(ToolchainKind.go);
    const goEnvironment = {
      GOPROXY: proxy.proxyUrl,
      GOSUMDB: 'off',
      GOFLAGS: '-mod=mod',
      GOMODCACHE: join(workRoot, 'gomodcache'),
      GOTOOLCHAIN: 'local',
    };

    await runTool(go, ['get', `${modulePath}@v1.0.0`], {
      cwd: consumer,
      environment: goEnvironment,
    });
    const run = await runTool(go, ['run', '.'], { cwd: consumer, environment: goEnvironment });

    expect(run.stdout.trim()).toBe('widget');
    const fetched = proxy.requests.map((r) => r.path);
    expect(fetched).toContain(`/${modulePath}/@v/v1.0.0.zip`);
    expect(fetched).toContain(`/${modulePath}/@v/v1.0.0.info`);
  });
});
