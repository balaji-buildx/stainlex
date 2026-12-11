import type { ValidateFunction } from 'ajv';

import { runscopeApiTimeoutMs, runscopeApiUserAgent } from '../constants/runscope-api.constant.js';
import { RunscopeRequestFailedException } from '../exceptions/runscope-request-failed.exception.js';
import type { IRunscopeApiSettings } from '../interfaces/i-runscope-api-settings.js';
import type { IHttpRequester } from '../ports/http-requester.port.js';

/** The lowest status code that is not a success. */
const firstNonSuccessStatus = 300;

/**
 * The only door to the Runscope API: reads JSON over GET, with the user's token, through the HTTP requester port.
 *
 * @remarks
 * GET only, so a pull can never change a bucket. The token goes in the `Authorization: Bearer` header, a form that
 * is UNCONFIRMED (raw 10 section 1.4); it is never logged, written or put in an exception message. Every response is
 * the Runscope envelope `{ data, error, meta }` and the payload is its `data` (`api.wrapper:data` in
 * `fixture-assumptions.json`, final review B-I4). A refused connection, a timeout, an error status and a body that is
 * not JSON, has no `data` or is not the expected shape each raise `RunscopeRequestFailedException`, whose text names
 * the route and a fixed reason, never the body.
 */
export class RunscopeApiClient {
  /**
   * @param requester - sends the request; specs pass one built through `LoopbackOnlyHttpRequester`.
   * @param settings - the base URL and the token.
   */
  constructor(
    private readonly requester: IHttpRequester,
    private readonly settings: IRunscopeApiSettings,
  ) {}

  /**
   * Reads one route and narrows its JSON body.
   *
   * @param route - the path below the base URL, such as `/buckets/abc/tests`.
   * @param validate - narrows the parsed body; `TPayload` comes from it.
   * @returns the narrowed body.
   * @throws RunscopeRequestFailedException - for any failure above.
   */
  async get<TPayload>(route: string, validate: ValidateFunction<TPayload>): Promise<TPayload> {
    const exchange = await this.requester.send(
      {
        method: 'GET',
        url: `${this.settings.baseUrl.replace(/\/+$/, '')}${route}`,
        headers: {
          authorization: `Bearer ${this.settings.token}`,
          accept: 'application/json',
          'user-agent': runscopeApiUserAgent,
        },
        body: null,
        timeoutMs: runscopeApiTimeoutMs,
        allowedHosts: [],
      },
      new AbortController().signal,
    );
    if (exchange.failure !== null) {
      throw new RunscopeRequestFailedException(route, exchange.failure.reason);
    }
    if (exchange.status >= firstNonSuccessStatus) {
      throw new RunscopeRequestFailedException(route, `status ${String(exchange.status)}`);
    }
    return this.narrowBody(route, exchange.body, validate);
  }

  /**
   * @param route - the route read, for the refusal.
   * @param body - the response body: the `{ data, error, meta }` envelope.
   * @param validate - narrows the envelope's `data`.
   * @returns the narrowed `data`.
   * @throws RunscopeRequestFailedException - when the body is not JSON, has no `data` or is not the expected shape.
   */
  private narrowBody<TPayload>(
    route: string,
    body: Uint8Array,
    validate: ValidateFunction<TPayload>,
  ): TPayload {
    const data = this.unwrapEnvelope(route, body);
    if (!validate(data)) {
      const first = validate.errors?.[0];
      throw new RunscopeRequestFailedException(
        route,
        `the body is not the expected shape (/data${first?.instancePath ?? ''} ${first?.message ?? 'is invalid'})`,
      );
    }
    return data;
  }

  /**
   * @param route - the route read, for the refusal.
   * @param body - the response body.
   * @returns the envelope's `data`, parsed JSON that `narrowBody` narrows at once.
   * @throws RunscopeRequestFailedException - when the body is not JSON or has no `data`.
   */
  private unwrapEnvelope(route: string, body: Uint8Array): unknown {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(body));
    } catch {
      throw new RunscopeRequestFailedException(route, 'the body is not JSON');
    }
    if (typeof parsed !== 'object' || parsed === null || !('data' in parsed)) {
      throw new RunscopeRequestFailedException(route, 'the body has no data envelope');
    }
    return parsed.data;
  }
}
