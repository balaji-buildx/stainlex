import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FailOnThreshold } from '@stainlex/diagnostics';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { watchDebounceMs } from '../constants/watch-debounce.constant.js';
import { createStainlexCore } from '../core.module.js';
import type { IBuildOutcome } from '../interfaces/i-build-outcome.js';
import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { IFileWatchHandle } from '../interfaces/i-file-watch-handle.js';
import type { ILintWithInputs } from '../interfaces/i-lint-with-inputs.js';
import type { IFileWatcher } from '../ports/file-watcher.port.js';
import { LintWatchService } from './lint-watch.service.js';

/**
 * A watcher that touches no file system: it records what it was asked to watch and lets a spec
 * fire a change by hand.
 */
class FakeFileWatcher implements IFileWatcher {
  readonly watchedPathSets: Array<readonly string[]> = [];

  closedCount = 0;

  private listener: (() => void) | null = null;

  watch(paths: readonly string[], onChange: () => void): IFileWatchHandle {
    this.watchedPathSets.push(paths);
    this.listener = onChange;
    return {
      close: (): void => {
        this.closedCount += 1;
      },
    };
  }

  /** Fires a change on the most recent watch, as an editor's save would. */
  emitChange(): void {
    this.listener?.();
  }
}

/** The one fake the composition root binds instead of the Node adapter, for the real pipeline. */
const fakeWatcherHolder = vi.hoisted(() => ({ watcher: null as IFileWatcher | null }));

vi.mock('./node.file-watcher.js', () => ({
  NodeFileWatcher: class {
    watch(paths: readonly string[], onChange: () => void): IFileWatchHandle {
      if (fakeWatcherHolder.watcher === null) {
        throw new Error('The spec bound no fake watcher.');
      }
      return fakeWatcherHolder.watcher.watch(paths, onChange);
    }
  },
}));

const fixtureDirectory = fileURLToPath(
  new URL('../../../../test/fixtures/acme/m0/', import.meta.url),
);

/** An invalid config: `package_name` must be a string. */
const invalidPackageName = (text: string): string =>
  text.replace('typescript: { package_name: acme }', 'typescript: { package_name: 5 }');

/** A config edit that leaves one more Warning, `Config/UndocumentedKey`. */
const misspellClientSettings = (text: string): string =>
  text.replace('client_settings:', 'client_setings:');

/**
 * Collects every outcome a watch reports, and lets a spec wait for the next one.
 */
class OutcomeRecorder {
  readonly outcomes: IBuildOutcome[] = [];

  readonly faults: unknown[] = [];

  private waiters: Array<() => void> = [];

  readonly onOutcome = (outcome: IBuildOutcome): void => {
    this.outcomes.push(outcome);
    this.wake();
  };

  readonly onFault = (error: unknown): void => {
    this.faults.push(error);
    this.wake();
  };

  /** Resolves once `count` reports (outcomes and faults together) have arrived. */
  async waitForReports(count: number): Promise<void> {
    while (this.outcomes.length + this.faults.length < count) {
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
  }

  private wake(): void {
    for (const resolve of this.waiters.splice(0)) {
      resolve();
    }
  }
}

/** Lets every pending promise callback run, without moving the fake clock. */
async function flushPromises(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

const temporaryRoot = mkdtempSync(join(tmpdir(), 'stainlex-lint-watch-'));
let counter = 0;

afterAll(() => {
  rmSync(temporaryRoot, { recursive: true, force: true });
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  fakeWatcherHolder.watcher = null;
});

/**
 * A request for a fresh copy of the acme fixture.
 */
function prepareFixture(): IBuildRequest {
  counter += 1;
  const directory = join(temporaryRoot, `run-${counter}`);
  cpSync(fixtureDirectory, directory, { recursive: true });
  return {
    startDirectory: directory,
    configOverride: null,
    specOverrides: [],
    isVerbose: false,
    allowRemoteRefs: false,
    failOn: FailOnThreshold.error,
  };
}

/** Replaces the config of a prepared copy with an edit of the fixture's own. */
function writeConfig(request: IBuildRequest, edit: (text: string) => string): void {
  const fixtureConfig = readFileSync(join(fixtureDirectory, 'stainless.yml'), 'utf8');
  writeFileSync(join(request.startDirectory, 'stainless.yml'), edit(fixtureConfig));
}

/** An absolute path inside a prepared copy, POSIX-separated as the pipeline holds it. */
function posixPathIn(request: IBuildRequest, file: string): string {
  return join(request.startDirectory, file).split(sep).join('/');
}

/** The codes of an outcome's diagnostics. */
function codesOf(outcome: IBuildOutcome | undefined): string[] {
  return outcome?.diagnostics.map((diagnostic) => diagnostic.code) ?? [];
}

describe('watchLint through the composition root', () => {
  it('lint --watch reports a broken config, keeps running, then the fix; three edits in 50 ms give one run on the last content', async () => {
    const fileWatcher = new FakeFileWatcher();
    fakeWatcherHolder.watcher = fileWatcher;
    const core = createStainlexCore({
      clock: { now: () => new Date(0) },
      random: { nextFloat: () => 0.5 },
    });
    const request = prepareFixture();
    writeConfig(request, invalidPackageName);
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();

    const watching = core.watchLint(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    await recorder.waitForReports(1);
    await flushPromises();
    expect(recorder.outcomes[0]?.isFailing).toBe(true);
    expect(fileWatcher.watchedPathSets.at(-1)).toEqual([
      posixPathIn(request, '.stainless/workspace.json'),
      posixPathIn(request, 'openapi.yml'),
      posixPathIn(request, 'stainless.yml'),
    ]);

    writeConfig(request, (text) => text);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(watchDebounceMs - 1);
    expect(recorder.outcomes).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await recorder.waitForReports(2);
    expect(recorder.outcomes[1]).toMatchObject({ isFailing: false });
    expect(codesOf(recorder.outcomes[1])).toEqual(['Endpoint/NotConfigured']);

    writeConfig(request, invalidPackageName);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(25);
    writeConfig(request, (text) => text);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(25);
    writeConfig(request, misspellClientSettings);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(watchDebounceMs - 1);
    expect(recorder.outcomes).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await recorder.waitForReports(3);
    expect(codesOf(recorder.outcomes[2]).sort()).toEqual([
      'Config/UndocumentedKey',
      'Endpoint/NotConfigured',
    ]);

    controller.abort();
    await watching;
    expect(recorder.outcomes).toHaveLength(3);
    expect(recorder.faults).toEqual([]);
    expect(fileWatcher.closedCount).toBe(fileWatcher.watchedPathSets.length);
  });
});

describe('LintWatchService', () => {
  const request = prepareFixture();
  const passingOutcome: IBuildOutcome = {
    diagnostics: [],
    writtenTargets: [],
    failedTargets: [],
    error: null,
    isFailing: false,
  };

  /** A lint run that read every input, watching `inputPaths`. */
  function completeRun(inputPaths: readonly string[]): ILintWithInputs {
    return { outcome: passingOutcome, inputPaths, areInputPathsComplete: true };
  }

  it('three changes in 50 ms start one run, 200 ms after the last of them (trailing)', async () => {
    const fileWatcher = new FakeFileWatcher();
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();
    let runCount = 0;
    const lint = (): Promise<ILintWithInputs> => {
      runCount += 1;
      return Promise.resolve(completeRun(['/work/stainless.yml']));
    };
    const service = new LintWatchService(lint, fileWatcher, watchDebounceMs);

    const watching = service.watch(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    await recorder.waitForReports(1);
    await flushPromises();
    for (const gapMs of [25, 25, 0]) {
      fileWatcher.emitChange();
      await vi.advanceTimersByTimeAsync(gapMs);
    }
    await vi.advanceTimersByTimeAsync(watchDebounceMs - 1);
    expect(runCount).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(runCount).toBe(2);
    await vi.advanceTimersByTimeAsync(watchDebounceMs * 5);
    expect(runCount).toBe(2);

    controller.abort();
    await watching;
  });

  it('a change during a run is never dropped: a second run follows once it has settled', async () => {
    const fileWatcher = new FakeFileWatcher();
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();
    const secondRun = { finish: (): void => undefined };
    let runCount = 0;
    const lint = async (): Promise<ILintWithInputs> => {
      runCount += 1;
      if (runCount === 2) {
        await new Promise<void>((resolve) => {
          secondRun.finish = resolve;
        });
      }
      return completeRun(['/work/stainless.yml']);
    };
    const service = new LintWatchService(lint, fileWatcher, watchDebounceMs);

    const watching = service.watch(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    await recorder.waitForReports(1);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(watchDebounceMs);
    expect(runCount).toBe(2);
    fileWatcher.emitChange();
    secondRun.finish();
    await recorder.waitForReports(2);
    await vi.advanceTimersByTimeAsync(watchDebounceMs - 1);
    expect(runCount).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    await recorder.waitForReports(3);
    expect(runCount).toBe(3);

    controller.abort();
    await watching;
  });

  it('a run that throws is reported as a fault, and watching goes on with the files it watched', async () => {
    const fileWatcher = new FakeFileWatcher();
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();
    const fault = new Error('a stainlex bug');
    const runs: Array<() => ILintWithInputs> = [
      (): ILintWithInputs => completeRun(['/work/stainless.yml']),
      (): ILintWithInputs => {
        throw fault;
      },
      (): ILintWithInputs => completeRun(['/work/stainless.yml', '/work/openapi.yml']),
    ];
    const lint = (): Promise<ILintWithInputs> => {
      const run = runs.shift();
      return run === undefined
        ? Promise.reject(new Error('one run too many'))
        : Promise.resolve().then(run);
    };
    const service = new LintWatchService(lint, fileWatcher, watchDebounceMs);

    const watching = service.watch(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    await recorder.waitForReports(1);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(watchDebounceMs);
    await recorder.waitForReports(2);
    await flushPromises();
    expect(recorder.faults).toEqual([fault]);
    expect(fileWatcher.watchedPathSets.at(-1)).toEqual(['/work/stainless.yml']);
    fileWatcher.emitChange();
    await vi.advanceTimersByTimeAsync(watchDebounceMs);
    await recorder.waitForReports(3);
    await flushPromises();
    expect(recorder.outcomes).toHaveLength(2);
    expect(fileWatcher.watchedPathSets.at(-1)).toEqual([
      '/work/openapi.yml',
      '/work/stainless.yml',
    ]);

    controller.abort();
    await watching;
  });

  it('keeps every file it watched when a run stops before it has read them all, so the fixing edit is seen', async () => {
    const fileWatcher = new FakeFileWatcher();
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();
    const runs: ILintWithInputs[] = [
      completeRun(['/work/openapi.yml', '/work/parts/pet.yml', '/work/stainless.yml']),
      {
        outcome: passingOutcome,
        inputPaths: ['/work/stainless.yml'],
        areInputPathsComplete: false,
      },
      completeRun(['/work/openapi.yml', '/work/stainless.yml']),
    ];
    const lint = (): Promise<ILintWithInputs> => Promise.resolve(runs.shift() ?? completeRun([]));
    const service = new LintWatchService(lint, fileWatcher, watchDebounceMs);

    const watching = service.watch(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    for (const reportCount of [2, 3]) {
      await recorder.waitForReports(reportCount - 1);
      fileWatcher.emitChange();
      await vi.advanceTimersByTimeAsync(watchDebounceMs);
    }
    await recorder.waitForReports(3);
    await flushPromises();
    expect(fileWatcher.watchedPathSets).toEqual([
      ['/work/openapi.yml', '/work/parts/pet.yml', '/work/stainless.yml'],
      ['/work/openapi.yml', '/work/parts/pet.yml', '/work/stainless.yml'],
      ['/work/openapi.yml', '/work/stainless.yml'],
    ]);

    controller.abort();
    await watching;
  });

  it.each([
    [
      'found no input at all',
      (): Promise<ILintWithInputs> =>
        Promise.resolve({ outcome: passingOutcome, inputPaths: [], areInputPathsComplete: false }),
    ],
    [
      'threw before anything was watched',
      (): Promise<ILintWithInputs> => Promise.reject(new Error('a stainlex bug')),
    ],
  ])('watches the start directory when the first run %s', async (_case, lint) => {
    const fileWatcher = new FakeFileWatcher();
    const recorder = new OutcomeRecorder();
    const controller = new AbortController();
    const service = new LintWatchService(lint, fileWatcher, watchDebounceMs);

    const watching = service.watch(
      request,
      recorder.onOutcome,
      recorder.onFault,
      controller.signal,
    );
    await recorder.waitForReports(1);
    await flushPromises();
    expect(fileWatcher.watchedPathSets).toEqual([[request.startDirectory.split(sep).join('/')]]);

    controller.abort();
    await watching;
    expect(fileWatcher.closedCount).toBe(1);
  });
});
