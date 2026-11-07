import { mkdtempSync, ReadStream, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { runCalls } from './call-runner';
import { ConformanceCallShape } from './conformance-call-shape';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IJsonObject } from './interfaces/i-json-value';
import type { IRunEnvironment } from './interfaces/i-run-environment';
import type { ISdkFileOptions } from './interfaces/i-sdk-file-options';
import type { ISdkModule } from './interfaces/i-sdk-module';

/** The run's folder, holding `files/report.pdf` as the harness writes it. */
const runDirectory = mkdtempSync(join(tmpdir(), 'stainlex-driver-files-'));
/** The run's environment: its folder, and an importer these calls never reach. */
const runEnvironment: IRunEnvironment = {
  runDirectory,
  now: () => 0,
  importSdkModule: (modulePath) => Promise.reject(new Error(`no module ${modulePath}`)),
};
/** The file argument's path. */
const filePath = join(runDirectory, 'report.pdf');
/** The file's content. */
const fileBytes = Buffer.from('%PDF-1.7 report');

writeFileSync(filePath, fileBytes);

afterAll(() => {
  rmSync(runDirectory, { recursive: true, force: true });
});

/** The arguments of every `files.create` call, in call order. */
let receivedArguments: unknown[][];
/** The arguments of every `toFile` call, in call order. */
let toFileArguments: unknown[][];

/** What the fake `toFile` resolves to: a marker the method receives in the file's place. */
const uploadable = new Blob(['uploadable']);

/** The fake SDK's `files` resource. */
class FilesResource {
  create(...args: unknown[]): Promise<object> {
    receivedArguments.push(args);
    return Promise.resolve({ id: 'file_1' });
  }
}

/** The fake SDK's client class. */
class Acme {
  readonly files = new FilesResource();
}

/** A `files` resource whose `create` rejects when its signal has already aborted, as `fetch` does. */
class SignalAwareFilesResource {
  create(...args: unknown[]): Promise<object> {
    const options: unknown = args[args.length - 1];
    const signal: unknown =
      typeof options === 'object' && options !== null ? Reflect.get(options, 'signal') : null;
    if (signal instanceof AbortSignal && signal.aborted) {
      return Promise.reject(new Error('aborted before the request was sent'));
    }
    return Promise.resolve({ id: 'file_1' });
  }
}

/** A client whose `files.create` honours an aborted signal. */
class AcmeSignalAware {
  readonly files = new SignalAwareFilesResource();
}

/**
 * The fake `toFile`, recording what it was given.
 *
 * @param value - the file content: bytes or an async iterable of bytes.
 * @param name - the file name.
 * @param options - the file options.
 * @returns {@link uploadable}.
 */
function toFile(
  value: Uint8Array | AsyncIterable<Uint8Array>,
  name: string,
  options: ISdkFileOptions,
): Promise<Blob> {
  toFileArguments.push([value, name, options]);
  return Promise.resolve(uploadable);
}

const nameMap: IConformanceNameMap = {
  clientOptions: [],
  requestOptions: [],
  methods: [
    {
      neutral: 'files.create',
      memberPath: ['files', 'create'],
      positionalArguments: [],
      hasParamsArgument: true,
      callShape: ConformanceCallShape.request,
      hasRequestOptionsArgument: true,
      webSocketEntry: null,
      browserWebSocketEntry: null,
    },
  ],
};

/**
 * Builds the input of one `files.create` call whose `file` argument is a file reference.
 *
 * @param fileArgument - the `$file` value, as the harness writes it.
 * @returns the input.
 */
function inputWithFile(fileArgument: IJsonObject): IDriverInput {
  return {
    serverOrigin: 'http://127.0.0.1:4555',
    fixtureHostSuffix: '.conformance.invalid',
    clientOptions: {},
    calls: [
      {
        target: 'files.create',
        args: { purpose: 'assistants', file: { $file: fileArgument } },
        mode: 'await',
      },
    ],
  };
}

/**
 * Reads an async iterable of bytes to the end.
 *
 * @param chunks - the iterable.
 * @returns the bytes, joined.
 */
async function readAll(chunks: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) {
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

beforeEach(() => {
  receivedArguments = [];
  toFileArguments = [];
});

describe('runCalls, file arguments', () => {
  it('source path passes fs.createReadStream(path) and calls no toFile', async () => {
    const sdk: ISdkModule = { default: Acme };

    const report = await runCalls(
      sdk,
      nameMap,
      inputWithFile({ path: filePath, name: 'report.pdf', source: 'path' }),
      runEnvironment,
    );

    const params: unknown = receivedArguments[0]?.[0];
    const file: unknown =
      typeof params === 'object' && params !== null ? Reflect.get(params, 'file') : null;
    expect(report).toEqual({ outcomes: [{ result: { id: 'file_1' } }], faults: [], logs: [] });
    expect(file).toBeInstanceOf(ReadStream);
    if (file instanceof ReadStream) {
      expect(file.path).toBe(filePath);
      expect(await readAll(file)).toEqual(fileBytes);
    }
    expect(Reflect.get(params ?? {}, 'purpose')).toBe('assistants');
  });

  it('source path with a type passes await toFile(fs.createReadStream(path), name, { type }) (OD-35)', async () => {
    const report = await runCalls(
      { default: Acme, toFile },
      nameMap,
      inputWithFile({
        path: filePath,
        name: 'report.pdf',
        type: 'application/pdf',
        source: 'path',
      }),
      runEnvironment,
    );

    const [content, name, options] = toFileArguments[0] ?? [];
    expect(report.faults).toEqual([]);
    expect(toFileArguments).toHaveLength(1);
    expect(content).toBeInstanceOf(ReadStream);
    if (content instanceof ReadStream) {
      expect(content.path).toBe(filePath);
      expect(await readAll(content)).toEqual(fileBytes);
    }
    expect([name, options]).toEqual(['report.pdf', { type: 'application/pdf' }]);
    expect(receivedArguments[0]?.[0]).toEqual({ purpose: 'assistants', file: uploadable });
  });

  it('source bytes passes await toFile(readFileSync(path), name, { type })', async () => {
    const report = await runCalls(
      { default: Acme, toFile },
      nameMap,
      inputWithFile({
        path: filePath,
        name: 'report.pdf',
        type: 'application/pdf',
        source: 'bytes',
      }),
      runEnvironment,
    );

    expect(report.faults).toEqual([]);
    expect(toFileArguments).toEqual([[fileBytes, 'report.pdf', { type: 'application/pdf' }]]);
    expect(receivedArguments[0]?.[0]).toEqual({ purpose: 'assistants', file: uploadable });
  });

  it('source stream passes await toFile(an async iterable of the file, name, {}) without a type', async () => {
    const report = await runCalls(
      { default: Acme, toFile },
      nameMap,
      inputWithFile({ path: filePath, name: 'report.pdf', source: 'stream' }),
      runEnvironment,
    );

    const [content, name, options] = toFileArguments[0] ?? [];
    expect(report.faults).toEqual([]);
    expect(name).toBe('report.pdf');
    expect(options).toEqual({});
    expect(content).not.toBeInstanceOf(ReadStream);
    expect(content).not.toBeInstanceOf(Uint8Array);
    if (typeof content === 'object' && content !== null && Symbol.asyncIterator in content) {
      expect(await readAll(content as AsyncIterable<Uint8Array>)).toEqual(fileBytes);
    } else {
      expect.unreachable('the stream source is not an async iterable');
    }
  });

  it('a bytes or stream file argument without toFile on the SDK is a fault, and no method runs', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputWithFile({ path: filePath, name: 'report.pdf', source: 'bytes' }),
      runEnvironment,
    );

    expect(report).toEqual({
      outcomes: [{}],
      faults: ["call 0: file argument 'file' needs toFile, and the SDK exports none"],
      logs: [],
    });
    expect(receivedArguments).toEqual([]);
  });

  it("a $file below an argument's top level is passed on as JSON, never opened", async () => {
    const nested = { doc: { $file: { path: filePath, name: 'report.pdf', source: 'bytes' } } };
    const input = inputWithFile({ path: filePath, name: 'report.pdf', source: 'path' });
    const [call] = input.calls;
    const nestedInput: IDriverInput = {
      ...input,
      calls: call === undefined ? [] : [{ ...call, args: { meta: nested } }],
    };

    const report = await runCalls({ default: Acme, toFile }, nameMap, nestedInput, runEnvironment);

    expect(report.faults).toEqual([]);
    expect(toFileArguments).toEqual([]);
    expect(receivedArguments[0]?.[0]).toEqual({ meta: nested });
  });

  it('abortAfterMs starts once the file arguments are open, so a slow toFile cannot abort the call', async () => {
    const slowToFile = (
      value: Uint8Array | AsyncIterable<Uint8Array>,
      name: string,
      options: ISdkFileOptions,
    ): Promise<Blob> =>
      new Promise((resolve) => {
        setTimeout(() => {
          resolve(uploadable);
        }, 80);
        toFileArguments.push([value, name, options]);
      });
    const input = inputWithFile({ path: filePath, name: 'report.pdf', source: 'bytes' });
    const [call] = input.calls;
    const abortInput: IDriverInput = {
      ...input,
      calls: call === undefined ? [] : [{ ...call, mode: 'abortAfterMs', abortAfterMs: 40 }],
    };

    const report = await runCalls(
      { default: AcmeSignalAware, toFile: slowToFile },
      nameMap,
      abortInput,
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ result: { id: 'file_1' } }], faults: [], logs: [] });
  });
});
