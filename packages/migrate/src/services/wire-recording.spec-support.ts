import { execFile, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import type { IMockServer, IMockServerHandle } from '@stainlex/mock-server';
import {
  executableSuffix,
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  PYTHON_VERSION,
  planPythonSeed,
  renderInstallRequirements,
  requirePythonWheelhouse,
  resolvePythonEnvironment,
  resolveUvExecutable,
} from '../../../../tools/seed-python-wheelhouse.mjs';

const execFileText = promisify(execFile);

/** The repository root, where the seeded wheelhouse is. */
const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));

/** The pins a pytest run with xdist needs, picked from the seeded wheelhouse's list. */
const pytestPinPattern =
  /^(pytest|pytest-xdist|execnet|iniconfig|packaging|pluggy|colorama|pygments)==/;

/** Creating a venv and installing pytest offline outlasts the unit default. */
export const pythonInstallTimeoutMs = 240_000;

/** The body every request to the scripted mock server is answered with. */
export const scriptedMockBody = '{"ok":true}';

/**
 * Runs each request as a child process without blocking, so the recording proxy in the same process
 * answers while the child runs. As core's unisolated `ChildProcessService` does, the request's
 * variables go over the process environment. Migrate cannot import core.
 */
export class InheritingProcessRunner implements IProcessRunner {
  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    return new Promise((resolve) => {
      const child = spawn(request.command, [...request.args], {
        cwd: request.cwd,
        env: { ...process.env, ...request.environment },
        windowsHide: true,
      });
      let output = '';
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
        output += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
        output += chunk.toString('utf8');
      });
      const settle = (exitCode: number | null, spawnError: string | null): void =>
        resolve({
          exitCode,
          signal: null,
          timedOut: false,
          spawnError,
          stdout,
          stderr,
          output,
          outputHead: output,
          outputChars: output.length,
          isOutputCut: false,
        });
      child.on('error', (error) => settle(null, error.message));
      child.on('close', (code) => settle(code, null));
    });
  }
}

/**
 * The developer's Go, found from its GOROOT, and a venv's Python, as `IToolchain` resolves them in
 * production.
 */
export class InstalledWireToolchain implements IToolchain {
  /** The `go` executable under the installed GOROOT, once resolved. */
  private goExecutable: string | null = null;

  /**
   * @param pythonExecutable - the venv's Python, or `null` in a suite that runs no Python.
   */
  constructor(private readonly pythonExecutable: string | null) {}

  resolve(kind: ToolchainKind): string {
    if (kind === ToolchainKind.python && this.pythonExecutable !== null) {
      return this.pythonExecutable;
    }
    this.goExecutable ??= join(
      spawnSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).stdout.trim(),
      'bin',
      `go${executableSuffix}`,
    );
    return this.goExecutable;
  }
}

/**
 * A mock server that answers every request with {@link scriptedMockBody}, standing in for Prism so a
 * scripted baseline needs no spec.
 */
export class ScriptedMockServer implements IMockServer {
  async start(_specPath: string, port: number): Promise<IMockServerHandle> {
    const server = createServer((incoming, outgoing) => {
      incoming.resume();
      incoming.on('end', () => {
        outgoing.writeHead(200, { 'content-type': 'application/json' });
        outgoing.end(scriptedMockBody);
      });
    });
    await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
    return {
      baseUrl: `http://127.0.0.1:${String(port)}`,
      stop: () =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    };
  }
}

/**
 * Creates a venv on the seeded Python and installs pytest and xdist offline from the wheelhouse.
 *
 * @param root - the directory the venv goes under.
 * @returns the venv's Python.
 * @throws an error naming `pnpm seed:python` when the wheelhouse is not seeded.
 */
export async function installPytest(root: string): Promise<string> {
  requirePythonWheelhouse(repositoryRoot);
  const environment = join(root, 'venv');
  const requirements = join(root, 'requirements.txt');
  const pins = renderInstallRequirements(repositoryRoot, 2)
    .split('\n')
    .filter((pin) => pytestPinPattern.test(pin));
  writeFileSync(requirements, `${pins.join('\n')}\n`);
  const uv = resolveUvExecutable();
  await execFileText(
    uv,
    ['venv', '--offline', '--no-python-downloads', '--python', PYTHON_VERSION, environment],
    { env: { ...process.env, ...resolvePythonEnvironment(repositoryRoot) } },
  );
  const python = join(
    environment,
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  );
  const { installFlags } = planPythonSeed(repositoryRoot, root);
  await execFileText(uv, [
    'pip',
    'install',
    ...installFlags,
    '--python',
    python,
    '-r',
    requirements,
  ]);
  return python;
}

/** A scripted Python baseline's test file: two requests, each with a fresh idempotency UUID. */
const pythonBaselineTest = `import json
import os
import platform
import urllib.request
import uuid

base_url = os.environ.get("TEST_API_BASE_URL", "http://127.0.0.1:4010")


def send(method, path, body):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(base_url + path, data=data, method=method)
    request.add_header("Content-Type", "application/json")
    request.add_header("X-Stainless-Package-Version", "0.0.1")
    request.add_header("X-Stainless-Runtime-Version", platform.python_version())
    request.add_header("Idempotency-Key", f"stainless-python-retry-{uuid.uuid4()}")
    with urllib.request.urlopen(request) as response:
        return json.load(response)


def test_create():
    assert send("POST", "/v1/records?b=2&a=1", {"name": "first"}) == {"ok": True}


def test_list():
    assert send("GET", "/v1/records", None) == {"ok": True}
`;

/** A scripted Go baseline's test file: the same two requests, stdlib only. */
const goBaselineTest = `package wire

import (
	"bytes"
	"crypto/rand"
	"fmt"
	"net/http"
	"os"
	"runtime"
	"testing"
)

func baseURL() string {
	if envURL, ok := os.LookupEnv("TEST_API_BASE_URL"); ok {
		return envURL
	}
	return "http://localhost:4010"
}

func newKey() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}

func send(t *testing.T, method string, path string, body string) {
	req, err := http.NewRequest(method, baseURL()+path, bytes.NewBufferString(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Stainless-Package-Version", "0.0.1")
	req.Header.Set("X-Stainless-Runtime-Version", runtime.Version())
	req.Header.Set("Idempotency-Key", "stainless-go-retry-"+newKey())
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close()
}

func TestCreate(t *testing.T) { send(t, "POST", "/v1/records?b=2&a=1", \`{"name":"first"}\`) }

func TestList(t *testing.T) { send(t, "GET", "/v1/records", "") }
`;

/**
 * Writes a scripted Python baseline: one pytest file under `tests/`.
 *
 * @param root - the directory the baseline goes under.
 * @returns the baseline's directory.
 */
export function writePythonBaseline(root: string): string {
  const directory = mkdtempSync(join(root, 'python-baseline-'));
  mkdirSync(join(directory, 'tests'));
  writeFileSync(join(directory, 'tests', 'test_wire.py'), pythonBaselineTest);
  return directory;
}

/**
 * Writes a scripted Go baseline: a stdlib-only module with one `_test.go` file.
 *
 * @returns the baseline's directory.
 */
export function writeGoBaseline(): string {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-go-baseline-'));
  writeFileSync(join(directory, 'go.mod'), 'module example.com/wire\n\ngo 1.22\n');
  writeFileSync(join(directory, 'wire_test.go'), goBaselineTest);
  return directory;
}
