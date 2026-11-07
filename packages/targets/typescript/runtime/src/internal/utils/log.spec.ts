import { describe, expect, it } from 'vitest';

import { BaseStainlexClient } from '../../client-base';
import type { FinalRequestOptions } from '../request-options';
import { formatRequestDetails, loggerFor, parseLogLevel, redactURL, type Logger, type LogLevel } from './log';

/** A logger that records each line as its level and message. */
type RecordingLogger = Logger & { lines: string[] };

/** Builds a logger that records `<level> <message>` for each line it is given. */
function recordLines(): RecordingLogger {
  const lines: string[] = [];
  const recordAt =
    (level: string) =>
    (message: string): void => {
      lines.push(`${level} ${message}`);
    };
  return {
    lines,
    error: recordAt('error'),
    warn: recordAt('warn'),
    info: recordAt('info'),
    debug: recordAt('debug'),
  };
}

/** Builds a stand-in client with a recording logger at the level given. */
function clientAt(logLevel: LogLevel): { client: BaseStainlexClient; logger: RecordingLogger } {
  const logger = recordLines();
  return { client: new BaseStainlexClient({ logger, logLevel, bearerToken: 'k' }), logger };
}

describe('parseLogLevel', () => {
  it('gives each level back, and nothing for a source that gives none', () => {
    const { client } = clientAt('warn');

    expect(
      ['off', 'error', 'warn', 'info', 'debug'].map((level) => parseLogLevel(level, 'x', client)),
    ).toEqual(['off', 'error', 'warn', 'info', 'debug']);
    expect(parseLogLevel(undefined, 'x', client)).toBeUndefined();
    expect(parseLogLevel('', 'x', client)).toBeUndefined();
  });

  it('warns about a bad value, naming its source, and ignores it', () => {
    const { client, logger } = clientAt('warn');

    expect(parseLogLevel('loud', 'ClientOptions.logLevel', client)).toBeUndefined();
    expect(logger.lines).toEqual([
      'warn ClientOptions.logLevel was set to "loud", expected one of ["off","error","warn","info","debug"]',
    ]);
  });
});

describe('loggerFor', () => {
  it('writes the lines at the client level and above, and nothing below it', () => {
    const { client, logger } = clientAt('info');
    const leveled = loggerFor(client);

    leveled.debug('d');
    leveled.info('i');
    leveled.warn('w');
    leveled.error('e');

    expect(logger.lines).toEqual(['info i', 'warn w', 'error e']);
  });

  it('writes nothing at off', () => {
    const { client, logger } = clientAt('off');

    loggerFor(client).error('e');

    expect(logger.lines).toEqual([]);
  });
});

describe('formatRequestDetails', () => {
  it('writes *** for authorization, cookie, set-cookie and each redacted name, in any case', () => {
    const headers = new Headers({
      Authorization: 'Basic dTpw',
      Cookie: 'a=1',
      'Set-Cookie': 'b=2',
      'X-Api-Key': 'secret',
      Accept: 'application/json',
    });

    expect(formatRequestDetails({ headers }, ['x-api-KEY']).headers).toEqual({
      authorization: '***',
      cookie: '***',
      'set-cookie': '***',
      'x-api-key': '***',
      accept: 'application/json',
    });
    expect(formatRequestDetails({ headers: { 'x-api-key': 'secret' } }, []).headers).toEqual({
      'x-api-key': 'secret',
    });
  });

  it('drops the options headers, which can carry a credential', () => {
    const options: FinalRequestOptions = {
      method: 'post',
      path: '/oauth/token',
      headers: { Authorization: 'Basic dTpw' },
    };

    expect(formatRequestDetails({ options }, []).options).toEqual({ method: 'post', path: '/oauth/token' });
    expect(options.headers).toEqual({ Authorization: 'Basic dTpw' });
  });

  it('writes *** for a redacted query parameter of the URL, and keeps the rest as sent', () => {
    expect(
      formatRequestDetails({ url: 'https://api.example.invalid/x?a=%5B1%5D&api_key=secret#top' }, ['api_key'])
        .url,
    ).toBe('https://api.example.invalid/x?a=%5B1%5D&api_key=***#top');
  });

  it('prints retryOfRequestLogID as retryOf, and only when it is set', () => {
    expect(formatRequestDetails({ retryOfRequestLogID: 'log_1' }, [])).toEqual({ retryOf: 'log_1' });
    expect(formatRequestDetails({ retryOfRequestLogID: undefined }, [])).toEqual({});
  });
});

describe('redactURL', () => {
  it('keeps a URL without a query, and a text that is not a URL', () => {
    expect(redactURL('https://api.example.invalid/x', ['api_key'])).toBe('https://api.example.invalid/x');
    expect(redactURL('', ['api_key'])).toBe('');
  });

  it('matches an encoded name and leaves a pair without a value', () => {
    expect(redactURL('/x?api%5Fkey=s&api_key', ['api_key'])).toBe('/x?api%5Fkey=***&api_key');
  });
});
