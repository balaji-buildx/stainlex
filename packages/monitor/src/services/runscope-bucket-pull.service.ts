import { runscopeApiRoutes } from '../constants/runscope-api.constant.js';
import { RunscopeTokenMissingException } from '../exceptions/runscope-token-missing.exception.js';
import type { IRunscopeImportRequest } from '../interfaces/i-runscope-import-request.js';
import type { IRunscopeImportSource } from '../interfaces/i-runscope-import-source.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';
import {
  validateRunscopeEnvironmentList,
  validateRunscopeScheduleList,
  validateRunscopeTestExport,
  validateRunscopeTestSummaryList,
} from '../schemas/runscope-test-export.schema.js';
import { RunscopeApiClient } from './runscope-api-client.service.js';
import type { RunscopeExportReaderService } from './runscope-export-reader.service.js';

/**
 * Pulls a Runscope bucket through the API into the same import source the file reader builds (F48 task 951,
 * appendix F.1 step 1).
 *
 * @remarks
 * Read-only: the bucket's test list, each test's detail with its steps and its schedules, and the bucket's shared
 * environments, all by
 * GET. Tests are read one after another, so the pull stays inside Runscope's rate limits and the order is the
 * list's. The routes and the response wrappers are UNCONFIRMED; a body that does not fit the export shapes raises
 * `RunscopeRequestFailedException`.
 */
export class RunscopeBucketPullService {
  /**
   * @param requester - sends the API requests.
   * @param reader - reports the unknown keys of what was pulled, as it does for files.
   */
  constructor(
    private readonly requester: IHttpRequester,
    private readonly reader: RunscopeExportReaderService,
  ) {}

  /**
   * Pulls the bucket `--bucket` names.
   *
   * @param request - the import request; its `environment` holds the token under `tokenVariable`.
   * @returns the bucket's tests, their schedules and the environments; empty when the request names no bucket.
   * @throws RunscopeTokenMissingException - when the token variable is unset or empty.
   * @throws RunscopeRequestFailedException - when a request fails or a body is not the expected shape.
   */
  async pull(request: IRunscopeImportRequest): Promise<IRunscopeImportSource> {
    const source: IRunscopeImportSource = {
      tests: [],
      environments: [],
      schedules: [],
      unknownFields: [],
    };
    if (request.bucketKey === null) {
      return source;
    }
    const token = request.environment[request.tokenVariable];
    if (token === undefined || token === '') {
      throw new RunscopeTokenMissingException(request.tokenVariable);
    }
    const client = new RunscopeApiClient(this.requester, { baseUrl: request.apiBaseUrl, token });
    await this.pullTests(client, request.bucketKey, source);
    await this.pullEnvironments(client, request.bucketKey, source);
    return source;
  }

  /**
   * Reads the test list, then each test's detail and schedules, in the list's order.
   *
   * @param client - the API client.
   * @param bucketKey - the bucket.
   * @param source - receives the tests, their schedules and their unknown keys.
   */
  private async pullTests(
    client: RunscopeApiClient,
    bucketKey: string,
    source: IRunscopeImportSource,
  ): Promise<void> {
    const summaries = await client.get(
      runscopeApiRoutes.tests(bucketKey),
      validateRunscopeTestSummaryList,
    );
    for (const summary of summaries) {
      const route = runscopeApiRoutes.test(bucketKey, summary.id);
      const test = await client.get(route, validateRunscopeTestExport);
      source.tests.push(test);
      source.unknownFields.push(...this.reader.findUnknownFields(route, test));
      const schedulesRoute = runscopeApiRoutes.schedules(bucketKey, summary.id);
      const schedules = await client.get(schedulesRoute, validateRunscopeScheduleList);
      source.schedules.push(...schedules.map((schedule) => ({ schedule, test })));
      source.unknownFields.push(...this.reader.findUnknownFields(schedulesRoute, schedules));
    }
  }

  /**
   * Reads the bucket's shared environments.
   *
   * @param client - the API client.
   * @param bucketKey - the bucket.
   * @param source - receives the environments and their unknown keys.
   */
  private async pullEnvironments(
    client: RunscopeApiClient,
    bucketKey: string,
    source: IRunscopeImportSource,
  ): Promise<void> {
    const route = runscopeApiRoutes.environments(bucketKey);
    const environments = await client.get(route, validateRunscopeEnvironmentList);
    environments.forEach((environment, index) => {
      source.environments.push(environment);
      source.unknownFields.push(
        ...this.reader.findUnknownFields(`${route}#${String(index)}`, environment),
      );
    });
  }
}
