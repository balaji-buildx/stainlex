import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { IClock } from '@stainlex/writer-kit';

import type { IRunscopeImportRequest } from '../interfaces/i-runscope-import-request.js';
import type { IRunscopeImportRun } from '../interfaces/i-runscope-import-run.js';
import { createRunscopeImportService } from '../runscope-import.wiring.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';

/** A file import sends no request; this requester fails any that is attempted, so the pipeline never reaches a host. */
const refusingRequester: IHttpRequester = {
  send: () => Promise.reject(new Error('a file import sends no HTTP request')),
};

/** The version the expected trees name; the real command prints the package's. */
export const pipelineVersion = '0.0.0';

/**
 * Lists a fixture bucket's export files as a user passes them: `tests.json`, each environment in name order, and
 * `schedules.json` when the bucket has one.
 *
 * @param directory - the bucket's fixture directory.
 * @returns the file paths.
 */
export function listBucketFiles(directory: string): string[] {
  const environmentsDirectory = join(directory, 'environments');
  const schedulesPath = join(directory, 'schedules.json');
  return [
    join(directory, 'tests.json'),
    ...readdirSync(environmentsDirectory)
      .sort()
      .map((file) => join(environmentsDirectory, file)),
    ...(existsSync(schedulesPath) ? [schedulesPath] : []),
  ];
}

/**
 * Plans the import of one fixture bucket through the real `monitor import runscope` service (task 961), writing
 * nothing.
 *
 * @param directory - the bucket's fixture directory.
 * @param clock - the report's date.
 * @returns the files the import would write, the items and the fidelity.
 */
export function runImportPipeline(directory: string, clock: IClock): Promise<IRunscopeImportRun> {
  const request: IRunscopeImportRequest = {
    filePaths: listBucketFiles(directory),
    bucketKey: null,
    tokenVariable: 'RUNSCOPE_ACCESS_TOKEN',
    apiBaseUrl: 'http://127.0.0.1:9',
    outputDirectory: 'monitors',
    isDryRun: true,
    environment: {},
  };
  return createRunscopeImportService({
    clock,
    httpRequester: refusingRequester,
    generatorVersion: pipelineVersion,
  }).planImport(request);
}
