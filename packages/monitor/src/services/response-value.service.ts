import { isJsonValue, type JsonValue } from '@stainlex/config';

import { AssertionSource } from '../enums/assertion-source.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import { JsonPathService } from './json-path.service.js';

/** Reads one source from an exchange, given the JSONPath (default `$`) and the header name. */
type SourceReader = (
  exchange: IMonitorHttpExchange,
  path: string,
  name: string,
) => JsonValue | undefined;

/**
 * Reads the actual value of an assertion source from a recorded exchange (appendix A.4): `status` a number,
 * `header` the string or missing, `json` the JSONPath result or missing, `text` the body, `responseTime`
 * milliseconds, `responseSize` body bytes.
 */
export class ResponseValueService {
  private readonly readers: Readonly<Record<AssertionSource, SourceReader>> = {
    [AssertionSource.status]: (exchange) => exchange.status,
    [AssertionSource.header]: (exchange, _path, name) => this.readHeaderValues(exchange, name)[0],
    [AssertionSource.json]: (exchange, path) => this.readJson(exchange, path),
    [AssertionSource.text]: (exchange) => this.decodeBody(exchange),
    [AssertionSource.responseTime]: (exchange) => exchange.timeMs,
    [AssertionSource.responseSize]: (exchange) => exchange.body.byteLength,
  };

  constructor(private readonly jsonPath: JsonPathService = new JsonPathService()) {}

  /**
   * Reads one value.
   *
   * @param source - the part of the response.
   * @param exchange - the recorded exchange.
   * @param path - the JSONPath, for `json`; absent reads the whole body.
   * @param name - the header name, for `header`.
   * @returns the value; `undefined` when it is missing (no such header, a body that is not JSON, no value at the path).
   * @throws JsonPathUnsupportedException when `path` is outside the subset.
   */
  read(
    source: AssertionSource,
    exchange: IMonitorHttpExchange,
    path?: string,
    name?: string,
  ): JsonValue | undefined {
    return this.readers[source](exchange, path ?? '$', name ?? '');
  }

  /**
   * Reads a header by its name in any letter case, as the value list `ValueMatcherService` takes.
   *
   * @param exchange - the recorded exchange.
   * @param name - the header name.
   * @returns `[]` when the header is absent, else its one value.
   */
  readHeaderValues(exchange: IMonitorHttpExchange, name: string): string[] {
    const wanted = name.toLowerCase();
    const found = Object.entries(exchange.headers).find(([key]) => key.toLowerCase() === wanted);
    return found === undefined ? [] : [found[1]];
  }

  /** The body as UTF-8 text. */
  private decodeBody(exchange: IMonitorHttpExchange): string {
    return new TextDecoder().decode(exchange.body);
  }

  /** The value at `path` in the JSON body; missing when the body is not JSON. */
  private readJson(exchange: IMonitorHttpExchange, path: string): JsonValue | undefined {
    const segments = this.jsonPath.parse(path);
    let parsed: unknown;
    try {
      parsed = JSON.parse(this.decodeBody(exchange));
    } catch {
      return undefined;
    }
    return isJsonValue(parsed) ? this.jsonPath.read(segments, parsed) : undefined;
  }
}
