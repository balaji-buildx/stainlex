import type { IHttpRequester, IMonitorHttpExchange } from '@stainlex/monitor';

import { gcpRequestTimeoutMs, gcsApiOrigin } from '../constants/gcp-endpoint.constant.js';
import type { IGcsObjectClient } from '../interfaces/i-gcs-object-client.js';
import type { IGcsObjectRead } from '../interfaces/i-gcs-object-read.js';
import type { IGcsObjectWrite } from '../interfaces/i-gcs-object-write.js';
import type { IGcsWriteResult } from '../interfaces/i-gcs-write-result.js';
import type { IGcpTokenProvider } from '../ports/gcp-token-provider.port.js';
import { readGeneration, readListingPage } from './gcs-response.function.js';

const preconditionFailedStatus = 412;
const notFoundStatus = 404;

/**
 * The Cloud Storage JSON API over `IHttpRequester` (F48, M16 task 1040, G17), with the Cloud Run service account's
 * token; the Google SDK is not used.
 *
 * @remarks
 * A read is two calls: the metadata, for the generation, then the bytes pinned to that generation with
 * `ifGenerationMatch`, so the text and the generation always belong together. A write is one `uploadType=media`
 * upload carrying `ifGenerationMatch`. No message names a token or an object's body.
 */
export class JsonApiGcsObjectClient implements IGcsObjectClient {
  /**
   * @param httpRequester - sends the calls.
   * @param tokenProvider - gives the bearer token.
   * @param origin - Cloud Storage's origin; specs point it at a fake.
   */
  constructor(
    private readonly httpRequester: IHttpRequester,
    private readonly tokenProvider: IGcpTokenProvider,
    private readonly origin: string = gcsApiOrigin,
  ) {}

  /**
   * Reads one object and its generation.
   *
   * @param bucket - the bucket.
   * @param name - the object's name.
   * @returns the text and generation; neither when the object is missing, and the problem when it could not be read,
   *   a failure to get a token or an unreadable answer included; never a rejection.
   */
  async read(bucket: string, name: string): Promise<IGcsObjectRead> {
    const objectUrl = `${this.origin}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}`;
    try {
      return await this.readObject(objectUrl);
    } catch (error) {
      return { text: null, generation: null, problem: this.describeFault(error, 'read') };
    }
  }

  /**
   * Writes one object, only while its generation is the one given.
   *
   * @param object - the object, with the generation it must still have.
   * @returns whether it was written, whether the precondition failed, and why not; a failure to get a token is a
   *   problem here, never a rejection.
   */
  async write(object: IGcsObjectWrite): Promise<IGcsWriteResult> {
    const query = new URLSearchParams({ uploadType: 'media', name: object.name });
    if (object.ifGenerationMatch !== null) {
      query.set('ifGenerationMatch', object.ifGenerationMatch);
    }
    try {
      const exchange = await this.send(
        'POST',
        `${this.origin}/upload/storage/v1/b/${encodeURIComponent(object.bucket)}/o?${query.toString()}`,
        { 'content-type': object.contentType },
        new TextEncoder().encode(object.body),
      );
      const problem = this.describeProblem(exchange, 'write');
      return {
        isWritten: problem === null,
        isPreconditionFailed:
          exchange.failure === null && exchange.status === preconditionFailedStatus,
        problem,
      };
    } catch (error) {
      return {
        isWritten: false,
        isPreconditionFailed: false,
        problem: this.describeFault(error, 'write'),
      };
    }
  }

  /**
   * Lists the names of the objects under a prefix.
   *
   * @param bucket - the bucket.
   * @param prefix - the names' common start.
   * @returns every name, across pages; rejects when a page cannot be read.
   */
  async list(bucket: string, prefix: string): Promise<string[]> {
    const names: string[] = [];
    let pageToken: string | undefined;
    do {
      const query = new URLSearchParams({ prefix });
      if (pageToken !== undefined) {
        query.set('pageToken', pageToken);
      }
      const exchange = await this.send(
        'GET',
        `${this.origin}/storage/v1/b/${encodeURIComponent(bucket)}/o?${query.toString()}`,
        {},
        null,
      );
      const problem = this.describeProblem(exchange, 'list');
      if (problem !== null) {
        throw new Error(problem);
      }
      const page = readListingPage(exchange.body);
      names.push(...page.names);
      pageToken = page.nextPageToken ?? undefined;
    } while (pageToken !== undefined);
    return names;
  }

  /**
   * Deletes one object.
   *
   * @param bucket - the bucket.
   * @param name - the object's name.
   * @returns once the object is gone, a missing one included; rejects when it cannot be deleted.
   */
  async delete(bucket: string, name: string): Promise<void> {
    const exchange = await this.send(
      'DELETE',
      `${this.origin}/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}`,
      {},
      null,
    );
    if (exchange.failure === null && exchange.status === notFoundStatus) {
      return;
    }
    const problem = this.describeProblem(exchange, 'delete');
    if (problem !== null) {
      throw new Error(problem);
    }
  }

  /** Runs the two reads of one object; rejects only with a fault whose message names no token or body. */
  private async readObject(objectUrl: string): Promise<IGcsObjectRead> {
    const metadata = await this.send('GET', objectUrl, {}, null);
    if (metadata.failure === null && metadata.status === notFoundStatus) {
      return { text: null, generation: null, problem: null };
    }
    const metadataProblem = this.describeProblem(metadata, 'read');
    if (metadataProblem !== null) {
      return { text: null, generation: null, problem: metadataProblem };
    }
    const generation = readGeneration(metadata.body);
    const bytes = await this.send(
      'GET',
      `${objectUrl}?alt=media&ifGenerationMatch=${encodeURIComponent(generation)}`,
      {},
      null,
    );
    const bytesProblem = this.describeProblem(bytes, 'read');
    return bytesProblem === null
      ? { text: new TextDecoder().decode(bytes.body), generation, problem: null }
      : { text: null, generation: null, problem: bytesProblem };
  }

  private async send(
    method: string,
    url: string,
    headers: Record<string, string>,
    body: Uint8Array | null,
  ): Promise<IMonitorHttpExchange> {
    return this.httpRequester.send(
      {
        method,
        url,
        headers: { ...headers, authorization: `Bearer ${await this.tokenProvider.getToken()}` },
        body,
        timeoutMs: gcpRequestTimeoutMs,
        allowedHosts: [],
      },
      AbortSignal.timeout(gcpRequestTimeoutMs),
    );
  }

  /** @returns why an exchange is not a success, naming the cause and never the body; `null` for a `2xx`. */
  private describeProblem(exchange: IMonitorHttpExchange, action: string): string | null {
    if (exchange.failure !== null) {
      return `Cloud Storage could not be reached to ${action}: ${exchange.failure.reason}`;
    }
    const isSuccess = exchange.status >= 200 && exchange.status < 300;
    return isSuccess ? null : `Cloud Storage answered ${String(exchange.status)} to ${action}`;
  }

  /** @returns why a call failed before an answer arrived (a token, an unreadable answer); those messages hold no token or body. */
  private describeFault(error: unknown, action: string): string {
    return error instanceof Error ? error.message : `Cloud Storage could not be used to ${action}`;
  }
}
