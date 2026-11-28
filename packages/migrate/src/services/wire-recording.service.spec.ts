import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { goWireCommands, pythonWireCommands } from '../constants/wire-recording.constant.js';
import { ParityCheckKind } from '../enums/parity-check-kind.enum.js';
import type { IRecordedRequest } from '../interfaces/i-recorded-request.js';
import type { IWireRecordingRequest } from '../interfaces/i-wire-recording-request.js';
import {
  findFreePort,
  hashExchange,
  runScriptedExchange,
} from './recording-proxy-exchange.spec-support.js';
import { WireComparisonService } from './wire-comparison.service.js';
import { WireRecordingService } from './wire-recording.service.js';
import {
  InheritingProcessRunner,
  installPytest,
  InstalledWireToolchain,
  pythonInstallTimeoutMs,
  ScriptedMockServer,
  writeGoBaseline,
  writePythonBaseline,
} from './wire-recording.spec-support.js';

/**
 * The SHA-256 of the scripted TS parity exchange, taken from `test/parity/recording-proxy.ts` on
 * p2-integration 453937ad, before the proxy moved into this package.
 */
const preMoveExchangeHash = 'c2f6d606c2d65b871a7372c904be7e2e7ed05e918ea36e9568f65da9313b54c2';

/** The scripted baselines' idempotency header, as a config's `client_settings.idempotency.header`. */
const idempotencyHeader = 'idempotency-key';

/**
 * How long one suite command, and one test that records a suite twice, may run: a cold `go test`
 * build took 16–19 s alone and outlasted `unit-process`'s 30 s beside a parallel build.
 */
const suiteRunTimeoutMs = 120_000;

/** Go's settings for a stdlib-only module with no network: no proxy, no toolchain download. */
const offlineGoEnvironment: Readonly<Record<string, string>> = {
  GOPROXY: 'off',
  GOTOOLCHAIN: 'local',
  GOFLAGS: '-mod=mod',
};

/**
 * Records one directory twice through a fresh mock server and proxy.
 *
 * @param service - the recorder.
 * @param directory - the scripted baseline.
 * @param parts - the commands and their environment.
 * @returns the two recordings.
 */
async function recordTwice(
  service: WireRecordingService,
  directory: string,
  parts: Pick<IWireRecordingRequest, 'commands' | 'environment'>,
): Promise<IRecordedRequest[][]> {
  const recordings = await service.record({
    specPath: 'scripted.yml',
    mockPort: await findFreePort(),
    proxyPort: await findFreePort(),
    suiteDirectories: [directory, directory],
    ...parts,
  });
  return recordings.map(({ requests }) => requests);
}

/**
 * Asserts two recordings of one baseline are equal under output parity §5 and differ raw only in
 * their idempotency UUIDs, so the normalisation is what makes them equal.
 *
 * @param recordings - the two recordings.
 */
function expectIdenticalRecordings(recordings: readonly IRecordedRequest[][]): void {
  const [first = [], second = []] = recordings;
  expect(first.map((recorded) => `${recorded.method} ${recorded.path}?${recorded.query}`)).toEqual([
    'POST /v1/records?a=1&b=2',
    'GET /v1/records?',
  ]);
  expect(first[0]?.headers[idempotencyHeader]).not.toBe(second[0]?.headers[idempotencyHeader]);
  const withoutKeys = (recording: readonly IRecordedRequest[]): IRecordedRequest[] =>
    recording.map(({ headers, ...line }) => ({
      ...line,
      headers: { ...headers, [idempotencyHeader]: '' },
    }));
  expect(withoutKeys(second)).toEqual(withoutKeys(first));
  expect(
    new WireComparisonService().compare({ baseline: first, head: second, idempotencyHeader }),
  ).toEqual([]);
}

describe('WireRecordingService and WireComparisonService (M7 task 630)', () => {
  let root: string;
  let python: string;

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'stainlex-wire-recording-'));
    python = await installPytest(root);
  }, pythonInstallTimeoutMs);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /** A recorder on the developer's toolchains and the scripted mock server. */
  const createService = (): WireRecordingService =>
    new WireRecordingService(
      new InheritingProcessRunner(),
      new InstalledWireToolchain(python),
      new ScriptedMockServer(),
      { timeoutMs: suiteRunTimeoutMs, outputLimitChars: 20_000 },
    );

  it('keeps the TS parity wire results byte-identical after the move', async () => {
    const exchange = await runScriptedExchange();

    expect(hashExchange(exchange)).toBe(preMoveExchangeHash);
  });

  it(
    'records a scripted Python baseline identically twice',
    async () => {
      const recordings = await recordTwice(createService(), writePythonBaseline(root), {
        commands: pythonWireCommands,
        environment: {},
      });

      expectIdenticalRecordings(recordings);
    },
    suiteRunTimeoutMs,
  );

  it(
    'records a scripted Go baseline identically twice',
    async () => {
      const directory = writeGoBaseline();
      try {
        const recordings = await recordTwice(createService(), directory, {
          commands: goWireCommands,
          environment: offlineGoEnvironment,
        });

        expectIdenticalRecordings(recordings);
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
    suiteRunTimeoutMs,
  );

  it('reports a changed header as one wire difference', () => {
    const baseline: IRecordedRequest = {
      method: 'POST',
      path: '/v1/records',
      query: 'a=1',
      body: { name: 'first' },
      headers: {
        'content-type': 'application/json',
        'x-stainless-package-version': '1.0.0',
        'x-stainless-runtime-version': '3.12.8',
        [idempotencyHeader]: 'stainless-python-retry-0b6f1c2e-4d3a-4f5b-9c8d-7e6f5a4b3c2d',
        'x-stainless-retry-count': '0',
      },
    };
    const head: IRecordedRequest = {
      ...baseline,
      headers: {
        ...baseline.headers,
        'x-stainless-package-version': '0.0.0',
        'x-stainless-runtime-version': '3.14.0',
        [idempotencyHeader]: 'stainless-python-retry-9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
        'x-stainless-retry-count': '1',
      },
    };

    const differences = new WireComparisonService().compare({
      baseline: [baseline],
      head: [head],
      idempotencyHeader,
    });

    expect(differences).toEqual([
      {
        check: ParityCheckKind.wire,
        subject: 'POST /v1/records?a=1',
        detail:
          'the x-stainless-retry-count header is `0` from the baseline SDK and `1` from the new SDK',
      },
    ]);
  });

  it('shows no difference for a baseline-against-baseline upload or a version bump', () => {
    const upload = (boundary: string, version: string): IRecordedRequest[] => [
      {
        method: 'POST',
        path: '/v1/files',
        query: '',
        body: [{ name: 'file', fileName: 'notes.txt', type: 'text/plain', text: 'notes' }],
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
          'user-agent': `Anthropic/Python ${version}`,
          'x-stainless-package-version': version,
        },
      },
      {
        method: 'POST',
        path: '/v1/raw',
        query: '',
        body: `--${boundary}
Content-Disposition: form-data; name="a"

1
--${boundary}--
`,
        headers: {
          'content-type': `multipart/form-data; boundary="${boundary}"`,
          'user-agent': `Anthropic/Go ${version}`,
        },
      },
    ];
    const compare = (baseline: IRecordedRequest[], head: IRecordedRequest[]): unknown =>
      new WireComparisonService().compare({ baseline, head, idempotencyHeader });

    expect(compare(upload('a1b2c3d4e5f6', '0.90.0'), upload('0f9e8d7c6b5a', '0.90.0'))).toEqual([]);
    expect(compare(upload('a1b2c3d4e5f6', '0.90.0'), upload('a1b2c3d4e5f6', '0.91.0'))).toEqual([]);
  });

  it('reports an empty baseline, an extra request of one line and a changed body exactly', () => {
    const create = (name: string): IRecordedRequest => ({
      method: 'POST',
      path: '/v1/records',
      query: '',
      body: { name },
      headers: { 'content-type': 'application/json' },
    });
    const compare = (baseline: IRecordedRequest[], head: IRecordedRequest[]): unknown =>
      new WireComparisonService().compare({ baseline, head, idempotencyHeader });

    expect(compare([], [create('first')])).toEqual([
      {
        check: ParityCheckKind.wire,
        subject: 'the baseline recording',
        detail: "the baseline's tests sent no request, so the recordings prove nothing",
      },
    ]);
    expect(compare([create('first')], [create('second'), create('second')])).toEqual([
      {
        check: ParityCheckKind.wire,
        subject: 'POST /v1/records (request 1 of 2)',
        detail:
          'the body is {"name":"first"} from the baseline SDK and {"name":"second"} from the new SDK',
      },
      {
        check: ParityCheckKind.wire,
        subject: 'POST /v1/records (request 2 of 2)',
        detail: 'the new SDK sent this request and the baseline SDK did not',
      },
    ]);
  });

  it('keeps a user-agent class name and a multipart body change beyond the boundary as differences', () => {
    const request = (userAgent: string, boundary: string, value: string): IRecordedRequest => ({
      method: 'POST',
      path: '/v1/raw',
      query: '',
      body: `--${boundary}\r\nContent-Disposition: form-data; name="a"\r\n\r\n${value}\r\n--${boundary}--\r\n`,
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        'user-agent': userAgent,
      },
    });
    const compare = (baseline: IRecordedRequest, head: IRecordedRequest): unknown =>
      new WireComparisonService().compare({
        baseline: [baseline],
        head: [head],
        idempotencyHeader,
      });
    const maskedBody = (value: string): string =>
      JSON.stringify(
        `--<boundary>\r\nContent-Disposition: form-data; name="a"\r\n\r\n${value}\r\n--<boundary>--\r\n`,
      );

    expect(
      compare(
        request('AsyncAnthropic/Python 0.90.0', 'da', '1'),
        request('Anthropic/Python 0.91.0', 'xy', '1'),
      ),
    ).toEqual([
      {
        check: ParityCheckKind.wire,
        subject: 'POST /v1/raw',
        detail:
          'the user-agent header is `AsyncAnthropic/Python <present>` from the baseline SDK and `Anthropic/Python <present>` from the new SDK',
      },
    ]);
    expect(
      compare(
        request('Anthropic/Go 1.31.0', 'a1b2c3', '1'),
        request('Anthropic/Go 1.31.0', 'f6e5d4', '2'),
      ),
    ).toEqual([
      {
        check: ParityCheckKind.wire,
        subject: 'POST /v1/raw',
        detail: `the body is ${maskedBody('1')} from the baseline SDK and ${maskedBody('2')} from the new SDK`,
      },
    ]);
  });
});
