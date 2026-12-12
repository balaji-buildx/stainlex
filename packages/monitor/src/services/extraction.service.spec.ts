import { describe, expect, it } from 'vitest';

import { ExtractionSource } from '../enums/extraction-source.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import type { IMonitorHttpExchange } from '../interfaces/i-monitor-http-exchange.js';
import { ExtractionService } from './extraction.service.js';

const extraction = new ExtractionService();

const exchange: IMonitorHttpExchange = {
  status: 201,
  headers: { 'X-Request-Id': 'abc' },
  body: new TextEncoder().encode('{"id":7,"name":"n"}'),
  timeMs: 5,
  failure: null,
};

describe('ExtractionService', () => {
  it('extracts a string and a number from the JSON body', () => {
    expect(
      extraction.extract({ from: ExtractionSource.json, path: '$.name', as: 'n' }, exchange),
    ).toEqual({
      as: 'n',
      value: 'n',
    });
    expect(
      extraction.extract({ from: ExtractionSource.json, path: '$.id', as: 'id' }, exchange),
    ).toEqual({
      as: 'id',
      value: '7',
    });
  });

  it('extracts the whole body as text (2026-12-12)', () => {
    expect(extraction.extract({ from: ExtractionSource.text, as: 'body' }, exchange)).toEqual({
      as: 'body',
      value: '{"id":7,"name":"n"}',
    });
  });

  it('extracts a header case-insensitively', () => {
    expect(
      extraction.extract(
        { from: ExtractionSource.header, name: 'x-request-id', as: 'rid' },
        exchange,
      ),
    ).toEqual({
      as: 'rid',
      value: 'abc',
    });
  });

  it('extracts the status', () => {
    expect(extraction.extract({ from: ExtractionSource.status, as: 's' }, exchange)).toEqual({
      as: 's',
      value: '201',
    });
  });

  it('fails a step whose extraction finds nothing', () => {
    expect(
      extraction.extract({ from: ExtractionSource.json, path: '$.nope', as: 'x' }, exchange),
    ).toEqual({
      kind: MonitorFailureKind.assertion,
      reason: 'extract x: no value at $.nope',
    });
  });
});
