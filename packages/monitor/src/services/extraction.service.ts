import type { JsonValue } from '@stainlex/config';

import { AssertionSource } from '../enums/assertion-source.enum.js';
import { ExtractionSource } from '../enums/extraction-source.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IExtractedValue } from '../interfaces/i-extracted-value.js';
import type { IMonitorExtractionConfig } from '../interfaces/i-monitor-extraction-config.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import type { IMonitorStepFailure } from '../interfaces/i-monitor-step-failure.js';
import { ResponseValueService } from './response-value.service.js';

/** The assertion source that reads the same part of the response as each extraction source. */
const sourceOf: Readonly<Record<ExtractionSource, AssertionSource>> = {
  [ExtractionSource.json]: AssertionSource.json,
  [ExtractionSource.header]: AssertionSource.header,
  [ExtractionSource.status]: AssertionSource.status,
  [ExtractionSource.text]: AssertionSource.text,
};

/**
 * Stores a value of the response in a variable for later steps (appendix A.3).
 */
export class ExtractionService {
  constructor(private readonly responseValue: ResponseValueService = new ResponseValueService()) {}

  /**
   * Extracts one value.
   *
   * @param extraction - what to read and the variable to fill.
   * @param exchange - the recorded exchange.
   * @returns the value as text, or an `assertion` failure `extract <as>: no value at <path>` when the response
   *   holds none. A header is read case-insensitively.
   * @throws JsonPathUnsupportedException when the path is outside the subset.
   */
  extract(
    extraction: IMonitorExtractionConfig,
    exchange: IMonitorHttpExchange,
  ): IExtractedValue | IMonitorStepFailure {
    const found = this.responseValue.read(
      sourceOf[extraction.from],
      exchange,
      extraction.path,
      extraction.name,
    );
    if (found === undefined) {
      return {
        kind: MonitorFailureKind.assertion,
        reason: `extract ${extraction.as}: no value at ${extraction.path ?? extraction.name ?? extraction.from}`,
      };
    }
    return { as: extraction.as, value: this.toText(found) };
  }

  /** A string as it is; any other value as JSON text. */
  private toText(value: JsonValue): string {
    return typeof value === 'string' ? value : JSON.stringify(value);
  }
}
