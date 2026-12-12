import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { vi } from 'vitest';
import { createStainlexCore } from '@stainlex/core';
import { MonitorBundleTarget, type IRunOnceSummary } from '@stainlex/monitor';
import { runnerEnvironmentVariables } from '@stainlex/monitor-runners';
import {
  InMemoryS3ObjectClient,
  buildMonitorRuntimes,
} from '@stainlex/monitor-runners/test-support';

import type {
  ILambdaAcceptanceBundle,
  ILambdaAcceptanceBundleRequest,
  ILambdaAcceptanceS3,
} from '../interfaces/i-lambda-acceptance-bundle.js';

/**
 * Builds the real runtimes into `<scratchRoot>/runtime`, as `pnpm build` does, so no prior build is needed (1023, P15).
 *
 * @param scratchRoot - the spec's scratch directory.
 * @returns the directory holding `aws-lambda/index.mjs`, which `monitor bundle` copies.
 */
export async function buildScratchRuntimes(scratchRoot: string): Promise<string> {
  const runtimeDirectory = join(scratchRoot, 'runtime');
  await buildMonitorRuntimes(runtimeDirectory);
  return runtimeDirectory;
}

/**
 * Copies a check fixture into the scratch directory with each `__NAME__` placeholder replaced by an origin, because a
 * scripted server's port is only known once it runs and an environment's `baseUrl` takes no `{{env.NAME}}`.
 *
 * @param fixtureDirectory - the fixture's check directory.
 * @param destination - where the filled copy goes.
 * @param origins - the origin each placeholder stands for, by placeholder name (`PRIMARY_ORIGIN` for `__PRIMARY_ORIGIN__`).
 */
export function copyFilledFixture(
  fixtureDirectory: string,
  destination: string,
  origins: Readonly<Record<string, string>>,
): void {
  cpSync(fixtureDirectory, destination, { recursive: true });
  for (const file of readdirSync(destination)) {
    const path = join(destination, file);
    const filled = Object.entries(origins).reduce(
      (text, [name, origin]) => text.replaceAll(`__${name}__`, origin),
      readFileSync(path, 'utf8'),
    );
    writeFileSync(path, filled);
  }
}

/**
 * Runs `monitor bundle --target aws-lambda` through core, as the CLI does, and imports the bundle's data module.
 *
 * @param request - the scratch directory, the runtimes, the check fixture and its origins, the bundle's name and the
 *   seeded Deno.
 * @returns the bundle: its directory, the outcome and the imported data module.
 * @throws Error when `monitor bundle` refused, naming its diagnostics.
 */
export async function buildLambdaAcceptanceBundle(
  request: ILambdaAcceptanceBundleRequest,
): Promise<ILambdaAcceptanceBundle> {
  const { scratchRoot, runtimeDirectory, fixtureDirectory, origins, name, deno } = request;
  const directory = join(scratchRoot, name);
  const checkDirectory = join(scratchRoot, `${name}-checks`);
  mkdirSync(scratchRoot, { recursive: true });
  copyFilledFixture(fixtureDirectory, checkDirectory, origins);
  const core = createStainlexCore({
    clock: { now: () => new Date() },
    random: { nextFloat: () => Math.random() },
  });
  const outcome = await core.monitor.bundle({
    target: MonitorBundleTarget.awsLambda,
    checkDirectory,
    outputDirectory: directory,
    buildSource: {
      startDirectory: checkDirectory,
      configOverride: null,
      specOverrides: [],
      isVerbose: false,
      allowRemoteRefs: false,
    },
    runtimeDirectory,
    toolchain: { resolve: () => deno?.binary ?? join(scratchRoot, 'no-deno') },
    denoDirectory: deno?.directory ?? join(scratchRoot, 'no-deno-dir'),
  });
  if (outcome.isFailing) {
    throw new Error(
      `monitor bundle refused: ${outcome.diagnostics.map(({ code, message }) => `${code} ${message}`).join('; ')}`,
    );
  }
  return { directory, outcome };
}

/**
 * Imports the bundle's own `function/index.mjs`, which builds its parts at load from the process environment: stub the
 * environment before calling this.
 *
 * @param bundleDirectory - the bundle's root.
 * @returns the bundle's handler.
 * @throws Error when the module does not export a `handler` function.
 */
export async function importBundledHandler(
  bundleDirectory: string,
): Promise<() => Promise<IRunOnceSummary>> {
  const runtime: unknown = await import(
    pathToFileURL(join(bundleDirectory, 'function', 'index.mjs')).href
  );
  if (
    typeof runtime !== 'object' ||
    runtime === null ||
    !('handler' in runtime) ||
    typeof runtime.handler !== 'function'
  ) {
    throw new Error('the bundle exports no handler function');
  }
  const handler = runtime.handler;
  return async () => (await Reflect.apply(handler, undefined, [])) as IRunOnceSummary;
}

/**
 * Starts a local S3 endpoint (path-style `GET`, `PUT`, `DELETE` and list) over an in-memory bucket.
 *
 * @returns the endpoint: its origin, the bucket's content and how to stop it.
 */
export async function startS3Endpoint(): Promise<ILambdaAcceptanceS3> {
  const bucket = new InMemoryS3ObjectClient();
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    const [bucketName = '', ...keyParts] = decodeURIComponent(url.pathname).slice(1).split('/');
    const key = keyParts.join('/');
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      void answerS3(bucket, {
        method: request.method ?? '',
        bucketName,
        key,
        url,
        body: Buffer.concat(chunks),
      }).then(({ status, body }) => {
        response.writeHead(status, { 'content-type': 'application/xml' });
        response.end(body);
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    objects: bucket.objects,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** One path-style S3 request. */
interface IS3Request {
  method: string;
  bucketName: string;
  key: string;
  url: URL;
  body: Buffer;
}

/** One S3 answer: the status and the XML or object body. */
interface IS3Answer {
  status: number;
  body: string;
}

/** Answers one path-style S3 request from the in-memory bucket. */
async function answerS3(
  bucket: InMemoryS3ObjectClient,
  { method, bucketName, key, url, body }: IS3Request,
): Promise<IS3Answer> {
  if (method === 'PUT') {
    await bucket.putObject(bucketName, key, body.toString('utf8'), '');
    return { status: 200, body: '' };
  }
  if (method === 'DELETE') {
    await bucket.deleteObject(bucketName, key);
    return { status: 204, body: '' };
  }
  if (key === '') {
    const keys = await bucket.listKeys(bucketName, url.searchParams.get('prefix') ?? '');
    const contents = keys.map((listed) => `<Contents><Key>${listed}</Key></Contents>`).join('');
    return {
      status: 200,
      body: `<ListBucketResult><IsTruncated>false</IsTruncated>${contents}</ListBucketResult>`,
    };
  }
  const stored = await bucket.getObject(bucketName, key);
  return stored === null
    ? { status: 404, body: '<Error><Code>NoSuchKey</Code><Message>missing</Message></Error>' }
    : { status: 200, body: stored };
}

/**
 * Stubs the function's variables for a run of the bundled handler, pointing its `S3Client` at a local endpoint; the
 * spec's `afterEach` restores them with `vi.unstubAllEnvs()`.
 *
 * @param s3Origin - the local S3 endpoint's origin.
 * @param bucket - the bucket the state and reports go to.
 * @param variables - the check's variables and any runner variable beyond the bucket.
 */
export function stubS3Environment(
  s3Origin: string,
  bucket: string,
  variables: Readonly<Record<string, string>>,
): void {
  const stubs: Record<string, string> = {
    AWS_ENDPOINT_URL_S3: s3Origin,
    AWS_S3_FORCE_PATH_STYLE: 'true',
    AWS_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'acceptance-access-key',
    AWS_SECRET_ACCESS_KEY: 'acceptance-secret-key',
    AWS_REQUEST_CHECKSUM_CALCULATION: 'WHEN_REQUIRED',
    AWS_RESPONSE_CHECKSUM_VALIDATION: 'WHEN_REQUIRED',
    [runnerEnvironmentVariables.bucket]: bucket,
    ...variables,
  };
  for (const [name, value] of Object.entries(stubs)) {
    vi.stubEnv(name, value);
  }
}
