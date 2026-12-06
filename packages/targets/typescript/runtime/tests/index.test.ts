// Unit tests of the client core: construction, options and environment variables, the base URL,
// request headers and query, `withOptions`, the errors a response maps to, and logging. Every request goes to
// an injected `fetch`, so nothing here needs a mock server or the network.

// @stainlex-slot testClientImport
import StainlexClient from '../src/client';
// @stainlex-slot-end
import {
  APIConnectionError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  ConflictError,
  InternalServerError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
  StainlexError,
  UnprocessableEntityError,
} from '../src/core/error';
import type { RequestInfo } from '../src/internal/builtin-types';

type Options = NonNullable<ConstructorParameters<typeof StainlexClient>[0]>;

/**
 * One base URL an `environment` option selects, where its URL needs no server variable; with one environment,
 * the base URL a client gets with no options.
 */
interface IEnvironmentCase {
  options: Options;
  baseURL: string;
  /** Whether the environment is the one a client uses when none is chosen. */
  isDefault: boolean;
}

/** The environment variable the base URL falls back to, and whether construction needs a base URL. */
interface IBaseUrlCase {
  variableName: string;
  /** Whether the client has no environment to fall back to, so a base URL must be given. */
  isRequired: boolean;
}

/** One option the client reads from an environment variable or must be given. */
interface IOptionCase {
  optionName: string;
  /** The environment variable the option falls back to, or `null` when it reads none. */
  variableName: string | null;
  /** Whether construction fails when the option resolves to no value. */
  isRequired: boolean;
  buildOptions: (value: string | undefined) => Options;
  readOption: (client: StainlexClient) => string | null | undefined;
}

/** The options a client needs to be built, with sample values. */
const requiredOptions: Options = {
  // @stainlex-slot testClientOptions
  apiKey: 'My API Key',
  // @stainlex-slot-end
};

// @stainlex-slot testEnvironmentVariables
const baseUrlCase: IBaseUrlCase = { variableName: 'STAINLEX_BASE_URL', isRequired: false };
const environmentCases: IEnvironmentCase[] = [
  { options: { environment: 'production' }, baseURL: 'https://api.example.invalid', isDefault: true },
];
const optionCases: IOptionCase[] = [
  {
    optionName: 'apiKey',
    variableName: 'STAINLEX_API_KEY',
    isRequired: false,
    buildOptions: (value) => ({ apiKey: value }),
    readOption: (client) => client.apiKey,
  },
];
const logVariableName = 'STAINLEX_LOG';
// @stainlex-slot-end

const testBaseURL = 'http://localhost:5000/';

/** Builds a client for `testBaseURL`, with the sample required options, then `options`. */
const newClient = (options: Options = {}): StainlexClient =>
  new StainlexClient({ ...requiredOptions, baseURL: testBaseURL, ...options });

/** The URL without its query, which a client may add its own options to. */
const withoutQuery = (url: string): string => url.split('?')[0] ?? url;

/** Answers a request with a JSON body. */
const jsonResponse = (body: object, init: ResponseInit = {}): Response =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });

describe('instantiate client', () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env[baseUrlCase.variableName];
    for (const { variableName } of optionCases) {
      if (variableName !== null) {
        delete process.env[variableName];
      }
    }
  });

  afterEach(() => {
    process.env = env;
  });

  describe('defaultHeaders', () => {
    const client = newClient({ defaultHeaders: { 'X-My-Default-Header': '2' } });

    test('they are used in the request', async () => {
      const { req } = await client.buildRequest({ path: '/foo', method: 'post' });
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });

    test('can ignore `undefined` and leave the default', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        headers: { 'X-My-Default-Header': undefined },
      });
      expect(req.headers.get('x-my-default-header')).toEqual('2');
    });

    test('can be removed with `null`', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        headers: { 'X-My-Default-Header': null },
      });
      expect(req.headers.has('x-my-default-header')).toBe(false);
    });
  });

  describe('defaultQuery', () => {
    test('is added when the call gives no query', () => {
      const client = newClient({ defaultQuery: { apiVersion: 'foo' } });
      expect(new URL(client.buildURL('/foo', null)).searchParams.get('apiVersion')).toEqual('foo');
    });

    test('holds several parameters', () => {
      const client = newClient({ defaultQuery: { apiVersion: 'foo', hello: 'world' } });
      const { searchParams } = new URL(client.buildURL('/foo', null));
      expect(searchParams.get('apiVersion')).toEqual('foo');
      expect(searchParams.get('hello')).toEqual('world');
    });

    test('is overridden by the call, and removed by its `undefined`', () => {
      const client = newClient({ defaultQuery: { hello: 'world' } });
      expect(new URL(client.buildURL('/foo', { hello: 'there' })).searchParams.get('hello')).toEqual('there');
      expect(new URL(client.buildURL('/foo', { hello: undefined })).searchParams.has('hello')).toBe(false);
    });
  });

  test('custom fetch', async () => {
    const requestedUrls: RequestInfo[] = [];
    const client = newClient({
      fetch: (url) => {
        requestedUrls.push(url);
        return Promise.resolve(jsonResponse({ custom: true }));
      },
    });

    expect(await client.get('/foo')).toEqual({ custom: true });
    expect(requestedUrls.map((url) => withoutQuery(new Request(url).url))).toEqual([
      'http://localhost:5000/foo',
    ]);
  });

  test('explicit global fetch', async () => {
    // The global `fetch` type must be assignable to the client's `Fetch` option, and it is called.
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({ ok: true }));
    try {
      const client = newClient({ fetch: globalThis.fetch });
      expect(await client.get('/foo')).toEqual({ ok: true });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  test('normalized method', async () => {
    let capturedRequest: RequestInit | undefined;
    const client = newClient({
      fetch: (_url, init) => {
        capturedRequest = init;
        return Promise.resolve(jsonResponse({}));
      },
    });

    await client.patch('/foo');
    expect(capturedRequest?.method).toEqual('PATCH');
  });

  describe('baseUrl', () => {
    test('trailing slash', () => {
      const client = newClient({ baseURL: 'http://localhost:5000/custom/path/' });
      expect(withoutQuery(client.buildURL('/foo', null))).toEqual('http://localhost:5000/custom/path/foo');
    });

    test('no trailing slash', () => {
      const client = newClient({ baseURL: 'http://localhost:5000/custom/path' });
      expect(withoutQuery(client.buildURL('/foo', null))).toEqual('http://localhost:5000/custom/path/foo');
    });

    test('explicit option', () => {
      expect(newClient({ baseURL: 'https://example.com' }).baseURL).toEqual('https://example.com');
    });

    test('env variable', () => {
      process.env[baseUrlCase.variableName] = 'https://example.com/from_env';
      expect(newClient({ baseURL: undefined }).baseURL).toEqual('https://example.com/from_env');
    });

    test("a call's defaultBaseURL does not replace a base URL the client was given", async () => {
      const client = newClient({ baseURL: 'http://localhost:5000/' });
      expect(withoutQuery(client.buildURL('/foo', null, 'http://localhost:7000'))).toEqual(
        'http://localhost:5000/foo',
      );
      const { url } = await client.buildRequest({
        path: '/foo',
        method: 'get',
        defaultBaseURL: 'http://localhost:7000',
      });
      expect(withoutQuery(url)).toEqual('http://localhost:5000/foo');
    });

    test("a call's defaultBaseURL does not replace a base URL the env variable gave", () => {
      process.env[baseUrlCase.variableName] = 'https://example.com/from_env';
      const client = newClient({ baseURL: undefined });
      expect(withoutQuery(client.buildURL('/foo', null, 'http://localhost:7000'))).toEqual(
        'https://example.com/from_env/foo',
      );
    });

    if (!baseUrlCase.isRequired) {
      test("a call's defaultBaseURL replaces the base URL the environment gives", async () => {
        const client = new StainlexClient({ ...requiredOptions });
        expect(withoutQuery(client.buildURL('/foo', null, 'http://localhost:7000'))).toEqual(
          'http://localhost:7000/foo',
        );
        const { url } = await client.buildRequest({
          path: '/foo',
          method: 'get',
          defaultBaseURL: 'http://localhost:7000',
        });
        expect(withoutQuery(url)).toEqual('http://localhost:7000/foo');
      });
    }

    test("a base URL equal to the environment's URL is not an override (LI a443d3c3 client.ts:607-609)", () => {
      const defaultEnvironment = environmentCases.find(({ isDefault }) => isDefault);
      if (defaultEnvironment === undefined || baseUrlCase.isRequired) {
        return;
      }
      const client = new StainlexClient({ ...requiredOptions, baseURL: defaultEnvironment.baseURL });
      expect(withoutQuery(client.buildURL('/foo', null, 'http://localhost:7000'))).toEqual(
        'http://localhost:7000/foo',
      );
    });

    test('an empty defaultBaseURL is ignored', () => {
      const client = new StainlexClient({ ...requiredOptions, baseURL: testBaseURL });
      expect(withoutQuery(client.buildURL('/foo', null, ''))).toEqual('http://localhost:5000/foo');
    });

    test('explicit option over the env variable', () => {
      process.env[baseUrlCase.variableName] = 'https://example.com/from_env';
      expect(newClient({ baseURL: 'https://example.com/explicit' }).baseURL).toEqual(
        'https://example.com/explicit',
      );
    });

    for (const [title, value] of [
      ['empty', ''],
      ['blank', '  '],
    ] as const) {
      test(`${title} env variable is ignored`, () => {
        process.env[baseUrlCase.variableName] = value;
        const construct = (): StainlexClient => newClient({ baseURL: undefined });
        const defaultEnvironment = environmentCases.find(({ isDefault }) => isDefault);
        if (baseUrlCase.isRequired) {
          expect(construct).toThrow(StainlexError);
        } else if (defaultEnvironment !== undefined) {
          expect(construct().baseURL).toEqual(defaultEnvironment.baseURL);
        } else {
          expect(construct().baseURL).not.toEqual(value);
        }
      });
    }

    if (baseUrlCase.isRequired) {
      test('a client with no environments needs a base URL', () => {
        expect(() => newClient({ baseURL: undefined })).toThrow(StainlexError);
      });
    }

    for (const { options, baseURL, isDefault } of environmentCases) {
      test(`environment ${JSON.stringify(options)} selects ${baseURL}`, () => {
        const client = new StainlexClient({ ...requiredOptions, ...options });
        expect(client.baseURL).toEqual(baseURL);
      });

      if (isDefault) {
        test('the first environment is the default', () => {
          expect(new StainlexClient({ ...requiredOptions }).baseURL).toEqual(baseURL);
        });
      }

      // A client with one environment has no `environment` option, so nothing can be ambiguous.
      if (Object.keys(options).length > 0) {
        test(`a base URL and environment ${JSON.stringify(options)} together are refused`, () => {
          expect(() => new StainlexClient({ ...requiredOptions, ...options, baseURL: testBaseURL })).toThrow(
            StainlexError,
          );
        });
      }
    }
  });

  test('maxRetries option is correctly set', () => {
    expect(newClient({ maxRetries: 4 }).maxRetries).toEqual(4);
    // default
    expect(newClient().maxRetries).toEqual(2);
  });

  describe('withOptions', () => {
    test('creates a new client with overridden options', () => {
      const client = newClient({ maxRetries: 3 });

      const newOne = client.withOptions({ maxRetries: 5, baseURL: 'http://localhost:5001/' });

      expect(newOne.maxRetries).toEqual(5);
      expect(newOne.baseURL).toEqual('http://localhost:5001/');
      // The original is unchanged.
      expect(client.maxRetries).toEqual(3);
      expect(client.baseURL).toEqual(testBaseURL);
      expect(newOne).not.toBe(client);
      expect(newOne.constructor).toBe(client.constructor);
    });

    test('inherits options from the parent client', async () => {
      const client = newClient({
        defaultHeaders: { 'X-Test-Header': 'test-value' },
        defaultQuery: { 'test-param': 'test-value' },
      });

      const newOne = client.withOptions({ baseURL: 'http://localhost:5001/' });

      const url = new URL(newOne.buildURL('/foo', null));
      expect(`${url.origin}${url.pathname}`).toEqual('http://localhost:5001/foo');
      expect(url.searchParams.get('test-param')).toEqual('test-value');
      const { req } = await newOne.buildRequest({ path: '/foo', method: 'get' });
      expect(req.headers.get('x-test-header')).toEqual('test-value');
    });

    test('inherits the options the parent was given', () => {
      for (const optionCase of optionCases) {
        const client = newClient(optionCase.buildOptions('from-parent'));
        expect(optionCase.readOption(client.withOptions({ maxRetries: 1 }))).toEqual('from-parent');
      }
    });

    test('respects runtime property changes when creating a new client', () => {
      const client = newClient({ timeout: 1000 });

      // Change the client's properties directly after creation.
      client.baseURL = 'http://localhost:6000/';
      client.timeout = 2000;

      const newOne = client.withOptions({ maxRetries: 10 });

      expect(newOne.baseURL).toEqual('http://localhost:6000/');
      expect(newOne.timeout).toEqual(2000);
      expect(newOne.maxRetries).toEqual(10);
      expect(client.baseURL).toEqual('http://localhost:6000/');
      expect(client.timeout).toEqual(2000);
      expect(client.maxRetries).not.toEqual(10);
      expect(withoutQuery(newOne.buildURL('/bar', null))).toEqual('http://localhost:6000/bar');
    });
  });

  for (const { optionName, variableName, isRequired, buildOptions, readOption } of optionCases) {
    if (variableName !== null) {
      test(`${optionName} is read from the environment variable ${variableName}`, () => {
        process.env[variableName] = 'value-from-env';
        expect(readOption(newClient(buildOptions(undefined)))).toBe('value-from-env');
      });

      test(`${optionName} given as an option wins over ${variableName}`, () => {
        process.env[variableName] = 'value-from-env';
        expect(readOption(newClient(buildOptions('value-from-option')))).toBe('value-from-option');
      });
    }

    if (isRequired) {
      test(`construction without ${optionName} throws the SDK error`, () => {
        expect(() => newClient(buildOptions(undefined))).toThrow(StainlexError);
      });
    }
  }
});

describe('request building', () => {
  const client = newClient();

  describe('custom headers', () => {
    test('a later spelling wins, undefined leaves a value and null removes one', async () => {
      const { req } = await client.buildRequest({
        path: '/foo',
        method: 'post',
        body: { value: 'hello' },
        headers: { 'X-Foo': 'baz', 'x-foo': 'bar', 'x-Foo': undefined, 'x-baz': 'bam', 'X-Baz': null },
      });
      expect(req.headers.get('x-foo')).toEqual('bar');
      expect(req.headers.get('x-Foo')).toEqual('bar');
      expect(req.headers.get('X-Foo')).toEqual('bar');
      expect(req.headers.get('x-baz')).toEqual(null);
    });

    test('a call header replaces a default header of the same name', async () => {
      const withDefault = newClient({ defaultHeaders: { 'X-Foo': 'from-client' } });
      const { req } = await withDefault.buildRequest({
        path: '/foo',
        method: 'get',
        headers: { 'x-foo': 'from-call' },
      });
      expect(req.headers.get('x-foo')).toEqual('from-call');
    });

    test('a default header replaces one the client sets itself', async () => {
      const withDefault = newClient({ defaultHeaders: { Accept: 'text/plain' } });
      const { req } = await withDefault.buildRequest({ path: '/foo', method: 'get' });
      expect(req.headers.get('accept')).toEqual('text/plain');
    });
  });
});

describe('errors', () => {
  /** Builds a client that answers every request with `response`, and never retries. */
  const clientAnswering = (response: Response): StainlexClient =>
    newClient({ maxRetries: 0, fetch: () => Promise.resolve(response) });

  const statusCases: Array<[status: number, errorClass: new (...args: never[]) => APIError]> = [
    [400, BadRequestError],
    [401, AuthenticationError],
    [403, PermissionDeniedError],
    [404, NotFoundError],
    [409, ConflictError],
    [422, UnprocessableEntityError],
    [429, RateLimitError],
    [500, InternalServerError],
    [503, InternalServerError],
  ];

  for (const [status, errorClass] of statusCases) {
    test(`status ${status} is thrown as ${errorClass.name}`, async () => {
      const client = clientAnswering(
        jsonResponse(
          { message: 'went wrong', code: 'oops' },
          { status, headers: { 'x-request-id': 'req_1' } },
        ),
      );

      const thrown: unknown = await client.get('/foo').catch((error: unknown) => error);

      expect(thrown).toBeInstanceOf(errorClass);
      expect(thrown).toBeInstanceOf(APIError);
      expect(thrown).toBeInstanceOf(StainlexError);
      expect(thrown).toMatchObject({
        status,
        message: `${status} went wrong`,
        error: { message: 'went wrong', code: 'oops' },
        requestID: 'req_1',
      });
    });
  }

  test('a status with no class of its own is thrown as APIError itself', async () => {
    const client = clientAnswering(jsonResponse({ message: 'teapot' }, { status: 418 }));

    const thrown: unknown = await client.get('/foo').catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(APIError);
    expect(thrown).not.toBeInstanceOf(BadRequestError);
    expect(thrown).not.toBeInstanceOf(InternalServerError);
    expect(thrown).toMatchObject({ status: 418 });
  });

  test('a body that is not JSON is the error message', async () => {
    const client = clientAnswering(new Response('plain failure', { status: 400 }));

    const thrown: unknown = await client.get('/foo').catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(BadRequestError);
    expect(thrown).toMatchObject({ message: '400 plain failure' });
  });

  test('an empty body gives a status-only message', async () => {
    const client = clientAnswering(new Response(null, { status: 404 }));

    const thrown: unknown = await client.get('/foo').catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(NotFoundError);
    expect(thrown).toMatchObject({ message: '404 status code (no body)' });
  });

  test('a failed connection is thrown as APIConnectionError', async () => {
    const client = newClient({ maxRetries: 0, fetch: () => Promise.reject(new Error('socket hang up')) });

    const thrown: unknown = await client.get('/foo').catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(APIConnectionError);
    expect(thrown).toMatchObject({ cause: { message: 'socket hang up' } });
  });

  test('an aborted call is thrown as APIUserAbortError', async () => {
    const controller = new AbortController();
    const client = newClient({
      maxRetries: 0,
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          controller.abort();
        }),
    });

    await expect(client.get('/foo', { signal: controller.signal })).rejects.toThrow(APIUserAbortError);
  });
});

/** A logger whose methods are mocks. */
interface IMockLogger {
  debug: jest.Mock;
  info: jest.Mock;
  warn: jest.Mock;
  error: jest.Mock;
}

describe('logging', () => {
  const env = process.env;

  /** A logger whose four methods record their calls. */
  const newLogger = (): IMockLogger => ({
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  });

  /** A client that logs to `logger` and answers every request with an empty JSON object. */
  const newLoggingClient = (logger: IMockLogger, options: Options = {}): StainlexClient =>
    newClient({ logger, fetch: () => Promise.resolve(jsonResponse({})), ...options });

  beforeEach(() => {
    process.env = { ...env };
    delete process.env[logVariableName];
  });

  afterEach(() => {
    process.env = env;
  });

  test('the default log level is warn', () => {
    expect(newClient().logLevel).toBe('warn');
  });

  test('a request is logged at debug when the log level is debug', async () => {
    const logger = newLogger();

    await newLoggingClient(logger, { logLevel: 'debug' }).get('/foo');

    expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining('sending request'), expect.anything());
  });

  test('a request is not logged at debug when the log level is info', async () => {
    const logger = newLogger();

    await newLoggingClient(logger, { logLevel: 'info' }).get('/foo');

    expect(logger.debug).not.toHaveBeenCalled();
  });

  test('nothing is logged when the log level is off', async () => {
    const logger = newLogger();

    await newLoggingClient(logger, { logLevel: 'off' }).get('/foo');

    for (const method of Object.values(logger)) {
      expect(method).not.toHaveBeenCalled();
    }
  });

  test('the log variable sets the log level', () => {
    process.env[logVariableName] = 'debug';

    expect(newClient().logLevel).toBe('debug');
  });

  test('the log option overrides the log variable', async () => {
    const logger = newLogger();
    process.env[logVariableName] = 'debug';

    await newLoggingClient(logger, { logLevel: 'off' }).get('/foo');

    expect(logger.debug).not.toHaveBeenCalled();
  });

  test('a log variable that is not a level is warned about and the default level is kept', () => {
    const logger = newLogger();
    process.env[logVariableName] = 'not a log level';

    const client = newClient({ logger });

    expect(client.logLevel).toBe('warn');
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining(`process.env['${logVariableName}']`));
  });

  test('a log variable that is not a level draws no warning when the log option is given', () => {
    const logger = newLogger();
    process.env[logVariableName] = 'not a log level';

    const client = newClient({ logger, logLevel: 'debug' });

    expect(client.logLevel).toBe('debug');
    expect(logger.warn).not.toHaveBeenCalled();
  });

  test('a logged request redacts the auth header', async () => {
    const logger = newLogger();

    await newLoggingClient(logger, { logLevel: 'debug' }).get('/foo', {
      headers: { Authorization: 'Bearer top-secret-token', 'X-Visible': 'shown' },
    });

    const logged = JSON.stringify(logger.debug.mock.calls);
    expect(logged).not.toContain('top-secret-token');
    expect(logged).toContain('***');
    expect(logged).toContain('shown');
  });
});
