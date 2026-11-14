import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { crc32 } from 'node:zlib';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Throwaway spike (M6 task 554): in-process registry fakes satisfy the real clients, and a `file://`
 * `GOPROXY` built by `git archive` satisfies `go get`. Task 575 builds the real fakes from what this found.
 */

interface IPythonUpload {
  readonly fileName: string;
  readonly sha256: string;
}

const execFileAsync = promisify(execFile);
const stopFns: Array<() => Promise<void>> = [];
let workRoot = '';

/**
 * Runs `command` in a child Node process that first adds `extraEnvironment` to its own environment, so
 * the spec never reads the host's: the lint rule that bans `process.env` is for generator code, and
 * other specs embed it in child scripts the same way.
 */
const environmentRunner = [
  'const { execFileSync } = require("node:child_process");',
  'Object.assign(process.env, JSON.parse(process.argv[1]));',
  'const [command, ...args] = process.argv.slice(2);',
  'execFileSync(command, args, { stdio: "inherit", shell: process.platform === "win32" && command === "npm" });',
].join('\n');

async function run(
  command: string,
  args: readonly string[],
  cwd: string,
  extraEnvironment: Readonly<Record<string, string>> = {},
): Promise<string> {
  const { stdout } = await execFileAsync(
    process.execPath,
    ['-e', environmentRunner, JSON.stringify(extraEnvironment), command, ...args],
    { cwd, encoding: 'utf8' },
  );
  return stdout;
}

function readBody(request: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  stopFns.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}`;
}

/** One stored (uncompressed) zip entry: its local record and its central-directory record. */
function zipEntry(name: string, text: string, offset: number): { local: Buffer; central: Buffer } {
  const data = Buffer.from(text);
  const nameBytes = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc32(data), 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc32(data), 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE(offset, 42);
  return {
    local: Buffer.concat([local, nameBytes, data]),
    central: Buffer.concat([central, nameBytes]),
  };
}

/** A zip of stored entries: enough for a wheel, with no zip library. */
function storedZip(entries: Readonly<Record<string, string>>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const entry = zipEntry(name, text, offset);
    locals.push(entry.local);
    centrals.push(entry.central);
    offset += entry.local.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(locals.length, 8);
  end.writeUInt16LE(locals.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

beforeAll(() => {
  workRoot = mkdtempSync(join(tmpdir(), 'stainlex-554-'));
});

afterAll(async () => {
  await Promise.all(stopFns.map((stop) => stop()));
  rmSync(workRoot, { recursive: true, force: true });
});

/** The npm registry subset: packument `GET`, `PUT` publish, and the dist-tag `PUT`. */
function npmFake(packuments: Map<string, Record<string, unknown>>): Server {
  return createServer((request, response) => {
    void (async (): Promise<void> => {
      const url = decodeURIComponent(request.url ?? '');
      const name = url.slice(1);
      const tagMatch = /^\/-\/package\/([^/]+)\/dist-tags\/([^/]+)$/.exec(url);
      if (
        request.method === 'GET' &&
        tagMatch === null &&
        /^\/-\/package\/[^/]+\/dist-tags$/.test(url)
      ) {
        const listed = packuments.get(url.split('/')[3] ?? '')?.['dist-tags'] ?? {};
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(listed));
      } else if (request.method === 'PUT' && tagMatch !== null) {
        const version = JSON.parse((await readBody(request)).toString()) as string;
        const tags = packuments.get(tagMatch[1] ?? '')?.['dist-tags'] as Record<string, string>;
        tags[tagMatch[2] ?? ''] = version;
        response.end('{}');
      } else if (request.method === 'PUT') {
        const body = JSON.parse((await readBody(request)).toString()) as Record<string, unknown>;
        packuments.set(name, body);
        response.end('{"ok":true}');
      } else if (request.method === 'GET' && packuments.has(name)) {
        response.setHeader('content-type', 'application/json');
        response.end(JSON.stringify(packuments.get(name)));
      } else {
        response.statusCode = 404;
        response.end('{"error":"not found"}');
      }
    })();
  });
}

/** The PyPI subset: the legacy upload endpoint and one PEP 503 project page. */
function pypiFake(uploads: IPythonUpload[]): Server {
  return createServer((request, response) => {
    void (async (): Promise<void> => {
      if (request.method === 'POST' && request.url === '/legacy/') {
        const text = (await readBody(request)).toString('latin1');
        const fileName = /name="content"; filename="([^"]+)"/.exec(text)?.[1] ?? '';
        const sha256 = /name="sha256_digest"\r\n\r\n([0-9a-f]+)/.exec(text)?.[1] ?? '';
        uploads.push({ fileName, sha256 });
        response.end('OK');
      } else if (request.method === 'GET' && request.url === '/simple/spike-widget/') {
        const links = uploads.map(
          (u) => `<a href="/files/${u.fileName}#sha256=${u.sha256}">${u.fileName}</a>`,
        );
        response.setHeader('content-type', 'text/html');
        response.end(`<!DOCTYPE html><html><body>${links.join('')}</body></html>`);
      } else {
        response.statusCode = 404;
        response.end();
      }
    })();
  });
}

describe('npm fake: packument GET, PUT publish, dist-tags', () => {
  it('takes `npm publish --registry`, serves the packument and moves a dist-tag', async () => {
    const origin = await listen(npmFake(new Map()));
    const project = join(workRoot, 'npm-project');
    mkdirSync(project);
    writeFileSync(
      join(project, 'package.json'),
      JSON.stringify({ name: 'spike-widget', version: '1.0.0' }),
    );
    const userconfig = join(workRoot, 'npmrc');
    writeFileSync(userconfig, `//127.0.0.1:${new URL(origin).port}/:_authToken=spike\n`);
    const npmArgs = ['--registry', origin, '--userconfig', userconfig];
    await run('npm', ['publish', ...npmArgs], project);
    await run('npm', ['dist-tag', 'add', 'spike-widget@1.0.0', 'next', ...npmArgs], project);
    const view = await run(
      'npm',
      ['view', 'spike-widget', 'dist-tags', '--json', ...npmArgs],
      project,
    );
    expect(JSON.parse(view)).toEqual({ latest: '1.0.0', next: '1.0.0' });
  });
});

describe('PyPI fake: legacy upload and PEP 503 index', () => {
  it('takes `uv publish --publish-url` and lists the file on the simple index', async () => {
    const uploads: IPythonUpload[] = [];
    const origin = await listen(pypiFake(uploads));
    const wheel = join(workRoot, 'spike_widget-1.0.0-py3-none-any.whl');
    writeFileSync(
      wheel,
      storedZip({
        'spike_widget/__init__.py': '',
        'spike_widget-1.0.0.dist-info/METADATA':
          'Metadata-Version: 2.1\nName: spike-widget\nVersion: 1.0.0\n',
        'spike_widget-1.0.0.dist-info/WHEEL':
          'Wheel-Version: 1.0\nGenerator: spike\nRoot-Is-Purelib: true\nTag: py3-none-any\n',
        'spike_widget-1.0.0.dist-info/RECORD': '',
      }),
    );
    const publishArgs = ['--publish-url', `${origin}/legacy/`, '--username', '__token__'];
    await run('uv', ['publish', ...publishArgs, '--password', 'spike', wheel], workRoot, {
      UV_NO_CONFIG: '1',
    });
    const sha256 = createHash('sha256').update(readFileSync(wheel)).digest('hex');
    expect(uploads).toEqual([{ fileName: 'spike_widget-1.0.0-py3-none-any.whl', sha256 }]);
    const index = await (await fetch(`${origin}/simple/spike-widget/`)).text();
    expect(index).toContain(`spike_widget-1.0.0-py3-none-any.whl#sha256=${sha256}`);
  });
});

describe('Go proxy: file:// GOPROXY from git archive', () => {
  it('serves .info, .mod and .zip so `go get` resolves a tagged module', async () => {
    const modulePath = 'example.test/spike/widget';
    const source = join(workRoot, 'go-source');
    mkdirSync(source);
    writeFileSync(join(source, 'go.mod'), `module ${modulePath}\n\ngo 1.21\n`);
    writeFileSync(
      join(source, 'widget.go'),
      'package widget\n\n// Label names a widget.\nfunc Label() string { return "widget" }\n',
    );
    const identity = [
      '-c',
      'core.hooksPath=',
      '-c',
      'user.name=spike',
      '-c',
      'user.email=a@b.test',
    ];
    // Explicit locations override any GIT_* a hook exported, so these calls never touch another repository.
    const gitEnvironment = {
      GIT_DIR: join(source, '.git'),
      GIT_WORK_TREE: source,
      GIT_INDEX_FILE: join(source, '.git', 'index'),
    };
    const git = (...args: string[]): Promise<string> =>
      run('git', [...identity, ...args], source, gitEnvironment);
    await git('init', '-q', '-b', 'main');
    await git('add', '-A');
    await git('commit', '-q', '-m', 'init');
    await git('tag', 'v1.0.0');
    const versionDir = join(workRoot, 'goproxy', ...modulePath.split('/'), '@v');
    mkdirSync(versionDir, { recursive: true });
    const prefix = `--prefix=${modulePath}@v1.0.0/`;
    await git('archive', '--format=zip', prefix, '-o', join(versionDir, 'v1.0.0.zip'), 'v1.0.0');
    writeFileSync(join(versionDir, 'v1.0.0.mod'), readFileSync(join(source, 'go.mod')));
    writeFileSync(
      join(versionDir, 'v1.0.0.info'),
      '{"Version":"v1.0.0","Time":"2026-01-01T00:00:00Z"}',
    );
    writeFileSync(join(versionDir, 'list'), 'v1.0.0\n');
    const consumer = join(workRoot, 'go-consumer');
    mkdirSync(consumer);
    writeFileSync(join(consumer, 'go.mod'), 'module example.test/consumer\n\ngo 1.21\n');
    writeFileSync(
      join(consumer, 'main.go'),
      `package main\n\nimport (\n\t"fmt"\n\n\t"${modulePath}"\n)\n\nfunc main() { fmt.Println(widget.Label()) }\n`,
    );
    const goEnvironment = {
      GOPROXY: pathToFileURL(join(workRoot, 'goproxy')).href,
      GOSUMDB: 'off',
      GOFLAGS: '-mod=mod',
      GOMODCACHE: join(workRoot, 'gomodcache'),
      GOTOOLCHAIN: 'local',
    };
    await run('go', ['get', `${modulePath}@v1.0.0`], consumer, goEnvironment);
    expect((await run('go', ['run', '.'], consumer, goEnvironment)).trim()).toBe('widget');
  });
});
