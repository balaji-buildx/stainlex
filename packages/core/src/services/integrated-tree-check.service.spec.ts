import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type ISdkModel, ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import {
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type ITargetWriter,
  type IToolchain,
  TargetWriterRegistryService,
  ToolchainKind,
} from '@stainlex/writer-kit';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { externalToolchains } from '../constants/external-toolchains.constant.js';
import { CheckCommandUnavailableException } from '../exceptions/check-command-unavailable.exception.js';
import { MissingTargetWriterException } from '../exceptions/missing-target-writer.exception.js';
import { ToolchainNotFoundException } from '../exceptions/toolchain-not-found.exception.js';
import { buildAcmeSdkModel } from './acme-model.spec-support.js';
import { CheckCommandRunnerService } from './check-command-runner.service.js';
import { ChildProcessService } from './child-process.service.js';
import { EnvService } from './env.service.js';
import { IntegratedTreeCheckService } from './integrated-tree-check.service.js';

/** The TypeScript module, whose writer the stub writers are built over. */
const typescriptModule = createTypescriptModule(new ModelNamingService());

/**
 * Records every child it is asked to run and answers with one scripted ending.
 */
class ScriptedChildProcessService extends ChildProcessService {
  readonly requests: IChildProcessRequest[] = [];

  /** The ending every child gets. */
  ending: Partial<IChildProcessOutcome> = {};

  constructor() {
    super(new EnvService(), 1_000);
  }

  override run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    return Promise.resolve({
      exitCode: 0,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout: '',
      stderr: '',
      output: '',
      outputHead: '',
      outputChars: 0,
      isOutputCut: false,
      ...this.ending,
    });
  }
}

/**
 * A writer for a target with no lint step and no check-only configs, as the Python and Go writers
 * are, built over the TypeScript writer.
 *
 * @param target - the target's name.
 * @returns the writer.
 */
function writerWithoutChecks(target: string): ITargetWriter {
  const { typeScriptWriter } = typescriptModule;
  return {
    ...typeScriptWriter,
    target,
    checkCommands: [],
    write: typeScriptWriter.write.bind(typeScriptWriter),
    inspect: typeScriptWriter.inspect.bind(typeScriptWriter),
    buildCheckConfigFiles: () => [],
  };
}

/**
 * A toolchain whose every kind resolves to a fake path, but for the kinds named missing.
 *
 * @param missing - the kinds that are not on the machine.
 * @returns the toolchain.
 */
function toolchainWithout(...missing: ToolchainKind[]): IToolchain {
  return {
    resolve: (kind): string => {
      if (kind === ToolchainKind.nodePackage) {
        return process.execPath;
      }
      if (missing.includes(kind) || kind === ToolchainKind.builtBinary) {
        throw new ToolchainNotFoundException(externalToolchains[ToolchainKind.go]);
      }
      return `/opt/${kind}/bin/${kind}`;
    },
  };
}

/** The acme SDK model; the stub writers build no check-only configs from it. */
let model: ISdkModel;
let treeDirectory: string;
let children: ScriptedChildProcessService;

/**
 * Builds the service over the scripted children, the Python and Go stub writers and a toolchain.
 *
 * @param toolchain - the toolchain both the runner and the service resolve with.
 * @returns the service.
 */
function createService(toolchain: IToolchain): IntegratedTreeCheckService {
  const writers = [
    typescriptModule.typeScriptWriter,
    writerWithoutChecks('python'),
    writerWithoutChecks('go'),
  ];
  const runner = new CheckCommandRunnerService(
    new TargetWriterRegistryService(writers),
    children,
    toolchain,
    5_000,
  );
  return new IntegratedTreeCheckService(writers, runner, toolchain);
}

describe('IntegratedTreeCheckService (task 570-V)', () => {
  beforeAll(async () => {
    model = await buildAcmeSdkModel();
  });

  beforeEach(() => {
    treeDirectory = mkdtempSync(join(tmpdir(), 'stainlex-vet-tree-spec-'));
    children = new ScriptedChildProcessService();
  });

  afterEach(() => {
    rmSync(treeDirectory, { recursive: true, force: true });
  });

  it('vets Go with go vet in the tree, offline and on the pinned platform', async () => {
    const check = createService(toolchainWithout()).bindModel(model);

    const outcome = await check.check({ target: 'go', treeDirectory });

    expect(outcome).toEqual({ isPassed: true, command: 'go vet ./...', outputExcerpt: '' });
    const [request] = children.requests;
    expect(request).toMatchObject({
      command: '/opt/go/bin/go',
      args: ['vet', './...'],
      cwd: treeDirectory,
    });
    expect(request?.environment).toMatchObject({
      GOFLAGS: '',
      GOENV: 'off',
      GOOS: 'linux',
      GOARCH: 'amd64',
      GOPROXY: 'off',
    });
  });

  it("vets TypeScript with its writer's tsc --noEmit, from the check-only configs, removed afterwards", async () => {
    const outcome = await createService(toolchainWithout()).check(model, {
      target: 'typescript',
      treeDirectory,
    });

    expect(outcome.command).toBe('typescript/bin/tsc --noEmit -p tsconfig.json');
    const [request] = children.requests;
    expect(request?.command).toBe(process.execPath);
    expect(request?.args.slice(1)).toEqual(['--noEmit', '-p', 'tsconfig.json']);
    expect(request?.cwd).not.toBe(treeDirectory);
    expect(existsSync(request?.cwd ?? treeDirectory)).toBe(false);
  });

  it('vets Python with pyright when it is seeded, else with mypy', async () => {
    await createService(toolchainWithout()).check(model, { target: 'python', treeDirectory });
    await createService(toolchainWithout(ToolchainKind.pyright)).check(model, {
      target: 'python',
      treeDirectory,
    });

    expect(children.requests.map(({ command, args }) => [command, ...args])).toEqual([
      ['/opt/pyright/bin/pyright'],
      ['/opt/python/bin/python', '-m', 'mypy', '.'],
    ]);
  });

  it('runs a seeded pyright, an index.js, on Node', async () => {
    const seeded: IToolchain = {
      resolve: (kind) =>
        kind === ToolchainKind.pyright ? '/seed/pyright/index.js' : process.execPath,
    };

    await createService(seeded).check(model, { target: 'python', treeDirectory });

    expect(children.requests[0]).toMatchObject({
      command: process.execPath,
      args: ['/seed/pyright/index.js'],
    });
  });

  it('reports a failed check with its output, and throws when the check cannot run at all', async () => {
    const service = createService(toolchainWithout());
    children.ending = { exitCode: 1, output: 'vet: ./client.go:3:2: undefined: listAccounts\n' };

    await expect(service.check(model, { target: 'go', treeDirectory })).resolves.toEqual({
      isPassed: false,
      command: 'go vet ./...',
      outputExcerpt: 'vet: ./client.go:3:2: undefined: listAccounts',
    });
    children.ending = { exitCode: null, timedOut: true };
    await expect(service.check(model, { target: 'go', treeDirectory })).rejects.toThrow(
      CheckCommandUnavailableException,
    );
    await expect(
      createService(toolchainWithout(ToolchainKind.go)).check(model, {
        target: 'go',
        treeDirectory,
      }),
    ).rejects.toThrow(ToolchainNotFoundException);
    await expect(service.check(model, { target: 'kotlin', treeDirectory })).rejects.toThrow(
      MissingTargetWriterException,
    );
    expect(existsSync(treeDirectory)).toBe(true);
  });
});
