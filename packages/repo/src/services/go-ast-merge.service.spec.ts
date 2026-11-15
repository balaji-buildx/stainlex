import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import {
  FormatterFailedException,
  type IFormatter,
  type IOutputFile,
  type IToolchain,
} from '@stainlex/writer-kit';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { listUnformattedGoFiles } from '../../../../test/support/gofmt-check.mjs';
import { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';
import type { IGoMergeOutcome } from '../interfaces/i-go-merge-outcome.js';
import { createAstMergeService, file } from './ast-merge-stub.spec-support.js';
import { RecordingProcessRunner } from './git-fixture.spec-support.js';
import { GoAstMergeService } from './go-ast-merge.service.js';
import { GoMergeGrammar } from './go.merge-grammar.js';
import { GofmtFormatter } from './gofmt.formatter.js';

/** The developer's Go, found from its GOROOT, as `IToolchain` resolves it in production. */
class InstalledGoToolchain implements IToolchain {
  /** The `go` executable under the installed GOROOT. */
  private readonly goExecutable = join(
    spawnSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).stdout.trim(),
    'bin',
    process.platform === 'win32' ? 'go.exe' : 'go',
  );

  resolve(): string {
    return this.goExecutable;
  }
}

/** A formatter that rejects every file, as gofmt rejects one it cannot parse. */
class RejectingFormatter implements IFormatter {
  format(outputFile: IOutputFile): Promise<IOutputFile> {
    return Promise.reject(new FormatterFailedException(outputFile.path, 'rejected'));
  }
}

/** The Go variables a developer's environment settles, read from `go env`. */
const goVariableNames: readonly string[] = ['GOCACHE', 'GOMODCACHE', 'GOPATH'];

/**
 * What core's unisolated runner would pass on that `go` needs, standing in for the developer's
 * environment: Go's cache directories (as `go env` settles them) and a temporary directory.
 */
const userEnvironment: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    spawnSync('go', ['env', ...goVariableNames], { encoding: 'utf8' })
      .stdout.split(/\r?\n/)
      .slice(0, goVariableNames.length)
      .map((value, index): [string, string] => [goVariableNames[index] ?? '', value]),
  ),
  TEMP: tmpdir(),
  TMP: tmpdir(),
  TMPDIR: tmpdir(),
};

const toolchain = new InstalledGoToolchain();
let grammar: GoMergeGrammar;
let checkout: string;
let collector: DiagnosticCollector;
let runner: RecordingProcessRunner;

beforeAll(async () => {
  grammar = await GoMergeGrammar.load();
});

beforeEach(() => {
  checkout = mkdtempSync(join(tmpdir(), 'stainlex-go-merge-spec-'));
  writeFileSync(join(checkout, 'go.mod'), 'module example.com/sdk\n\ngo 1.22\n');
  mkdirSync(join(checkout, 'widget'));
  writeFileSync(join(checkout, 'widget', 'widget.go'), '<<<<<<< ours\n=======\n>>>>>>> theirs\n');
  collector = new DiagnosticCollector(diagnosticCatalogue);
  runner = new RecordingProcessRunner(userEnvironment);
});

afterEach(() => {
  rmSync(checkout, { recursive: true, force: true });
});

/**
 * Merges three versions of a Go file (`widget/widget.go` by default) with the Go merge, in the spec's checkout, whose
 * `widget.go` on disk still holds the pick's conflict markers.
 *
 * @param versions - the base, ours and theirs.
 * @param formatter - the formatter; gofmt unless a spec says otherwise.
 * @param path - the file's path in the checkout.
 * @returns the outcome.
 */
function merge(
  versions: readonly [string, string, string],
  formatter?: IFormatter,
  path = 'widget/widget.go',
): Promise<IGoMergeOutcome> {
  const [base, ours, theirs] = versions;
  const service = new GoAstMergeService(
    createAstMergeService(),
    formatter ?? new GofmtFormatter(toolchain, runner),
    toolchain,
    runner,
  );
  return service.merge(
    grammar,
    { checkout, files: [{ path, target: 'go', base, ours, theirs }] },
    collector,
  );
}

/**
 * Reads one version of a case of `test/fixtures/ast-merge/go/`.
 *
 * @param name - the case.
 * @param version - `base`, `ours`, `theirs` or `expected`.
 * @returns the file's text.
 */
function readFixture(name: string, version: string): string {
  return readFileSync(
    new URL(`../../../../test/fixtures/ast-merge/go/${name}/${version}`, import.meta.url),
    'utf8',
  );
}

const base = file(
  'package widget',
  '',
  'import (',
  '\t"fmt"',
  ')',
  '',
  '// Client calls the API.',
  'type Client struct{}',
  '',
  '// Get gets.',
  'func (c *Client) Get() string { return fmt.Sprint(1) }',
);

/** A generated method the new generated version adds. */
const generatedList = 'func (c *Client) List() []string { return nil }';

describe('GoAstMergeService', () => {
  it('resolves, sorts the unioned imports with gofmt, and raises the Note only then', async () => {
    const custom = 'func (c *Client) Env() string { return os.Getenv("X") }';
    const generated = 'func (c *Client) Up() string { return strings.ToUpper("x") }';
    const ours = `${base.replace('\t"fmt"\n', '\t"fmt"\n\t"os"\n')}\n${custom}\n`;
    const theirs = `${base.replace('\t"fmt"\n', '\t"strings"\n\t"fmt"\n')}\n${generated}\n`;
    const outcome = await merge([base, ours, theirs]);
    expect(outcome.verdict).toBe(AstMergeVerdict.resolved);
    const merged = outcome.merged?.get('widget/widget.go') ?? '';
    expect(merged).toBe(
      `${base.replace('\t"fmt"\n', '\t"fmt"\n\t"os"\n\t"strings"\n')}\n${generated}\n\n${custom}\n`,
    );
    const written = mkdtempSync(join(tmpdir(), 'stainlex-go-merge-written-'));
    writeFileSync(join(written, 'widget.go'), merged);
    expect(listUnformattedGoFiles(toolchain, written)).toEqual([]);
    rmSync(written, { recursive: true, force: true });
    expect(collector.list().map(({ code }) => code)).toEqual(['Repo/SemanticMergeApplied']);
  });

  it('vets offline, through an overlay, in the package of the merged file', async () => {
    await merge([base, base, `${base}\n${generatedList}\n`]);
    const vet = runner.requests.find(({ args }) => args[0] === 'vet');
    expect(vet?.cwd).toBe(checkout);
    expect(vet?.args.slice(2)).toEqual(['./widget']);
    expect(vet?.args[1]).toMatch(/^-overlay=.+overlay\.json$/);
    expect(vet?.environment).toEqual({ GOPROXY: 'off', GOTOOLCHAIN: 'local' });
  });

  it('conflicts, with no Note, when a side deleted an import custom code still uses', async () => {
    const ours = `${base}\nfunc (c *Client) Describe() string { return fmt.Sprint(2) }\n`;
    const theirs = base
      .replace('import (\n\t"fmt"\n)\n\n', '')
      .replace('return fmt.Sprint(1)', 'return "1"');
    expect(await merge([base, ours, theirs])).toEqual({
      verdict: AstMergeVerdict.conflict,
      merged: null,
    });
    expect(collector.list()).toEqual([]);
    expect(runner.requests.some(({ args }) => args[0] === 'vet')).toBe(true);
  });

  it('conflicts, with no Note, on an import left unused, which re-parses cleanly', async () => {
    const ours = `${base}\nfunc (c *Client) Custom() int { return 2 }\n`;
    const theirs = base.replace('return fmt.Sprint(1)', 'return "1"');
    expect((await merge([base, ours, theirs])).verdict).toBe(AstMergeVerdict.conflict);
    expect(collector.list()).toEqual([]);
    expect(runner.requests.some(({ args }) => args[0] === 'vet')).toBe(true);
  });

  it('conflicts when gofmt rejects the merged file, and runs no vet', async () => {
    const outcome = await merge(
      [base, base, `${base}\n${generatedList}\n`],
      new RejectingFormatter(),
    );
    expect(outcome.verdict).toBe(AstMergeVerdict.conflict);
    expect(runner.requests).toEqual([]);
  });

  it('passes on the verdict of a file the AST merge left unresolved, and runs nothing', async () => {
    const twoInits = `${base}\nfunc init() {}\n\nfunc init() {}\n`;
    expect(await merge([twoInits, twoInits, base])).toEqual({
      verdict: AstMergeVerdict.inputRejected,
      merged: null,
    });
    expect(runner.requests).toEqual([]);
  });

  it.each([
    ['client-methods', 'client.go'],
    ['struct-fields', 'widget/widget.go'],
  ])('merges the %s fixture, at %s, to its expected text byte for byte', async (name, path) => {
    const versions = (['base', 'ours', 'theirs'] as const).map((version) =>
      readFixture(name, version),
    );
    const [baseVersion = '', ours = '', theirs = ''] = versions;
    const outcome = await merge([baseVersion, ours, theirs], undefined, path);
    expect(outcome.merged?.get(path)).toBe(readFixture(name, 'expected'));
  });
});

describe('GofmtFormatter', () => {
  it('sorts imports with the gofmt beside go, without the -s rewrites', async () => {
    const source = file(
      'package widget',
      '',
      'import (',
      '\t"os"',
      '\t"fmt"',
      ')',
      '',
      'var X = []int{int(1)}',
      '',
      'var _, _ = fmt.Sprint, os.Getenv',
    );
    const formatter = new GofmtFormatter(toolchain, runner);
    expect(await formatter.format({ path: 'w.go', content: source })).toEqual({
      path: 'w.go',
      content: source.replace('\t"os"\n\t"fmt"', '\t"fmt"\n\t"os"'),
    });
    expect(runner.requests[0]?.args).toEqual([]);
    expect(dirname(runner.requests[0]?.command ?? '')).toBe(dirname(toolchain.resolve()));
  });

  it('rejects a file it cannot parse with FormatterFailedException', async () => {
    const formatter = new GofmtFormatter(toolchain, runner);
    await expect(
      formatter.format({ path: 'w.go', content: 'package widget\n\nfunc {\n' }),
    ).rejects.toBeInstanceOf(FormatterFailedException);
  });
});
