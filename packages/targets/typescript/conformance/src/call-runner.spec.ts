import { beforeEach, describe, expect, it } from 'vitest';

import { runCalls } from './call-runner';
import { ErrorKind } from './error-kind';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IJsonObject } from './interfaces/i-json-value';
import type { IScenarioCall } from './interfaces/i-scenario-call';

/** The arguments of every SDK method call, in call order. */
let receivedArguments: unknown[][];
/** The `this` of every SDK method call, in call order. */
let receivedOwners: unknown[];
/** The options every client was built with, in build order. */
let receivedOptions: IJsonObject[];
/** The `accounts` resource of the client built last. */
let builtAccounts: unknown;

/** What every fake method answers: `created` is undefined, so the JSON round trip drops it. */
const account = { id: 'acc_1', created: undefined, nested: { at: 1 } };
/** {@link account} as the report carries it. */
const accountResult = { id: 'acc_1', nested: { at: 1 } };

/** One resource of the fake SDK, whose method records how it was called. */
class AccountsResource {
  retrieve(...args: unknown[]): Promise<typeof account> {
    receivedArguments.push(args);
    receivedOwners.push(this);
    return Promise.resolve(account);
  }
}

/** The fake SDK's client class, standing in for the default export of `src/index.ts`. */
class Acme {
  readonly accounts = new AccountsResource();
  readonly cards = new AccountsResource();

  constructor(options: IJsonObject) {
    receivedOptions.push(options);
    builtAccounts = this.accounts;
  }
}

/** The client error a generated SDK throws for a missing required option. */
class AcmeError extends Error {}

/** A client class whose constructor throws, as one does when a required option is missing. */
class AcmeMissingKey extends Acme {
  constructor(options: IJsonObject) {
    super(options);
    throw new AcmeError('The ACME_API_KEY environment variable is missing or empty');
  }
}

/** A client whose method resolves to nothing, as a 204 does. */
class AcmeEmpty extends Acme {
  override readonly accounts = Object.assign(new AccountsResource(), {
    retrieve: (): Promise<undefined> => Promise.resolve(undefined),
  });
}

/** A client whose method rejects with a plain TypeError, as a failed `fetch` does. */
class AcmeFailing extends Acme {
  override readonly accounts = Object.assign(new AccountsResource(), {
    retrieve: (): Promise<never> => Promise.reject(new TypeError('fetch failed')),
  });
}

const accountsRetrieve = {
  neutral: 'accounts.retrieve',
  memberPath: ['accounts', 'retrieve'],
  positionalArguments: ['account_id'],
  hasParamsArgument: false,
};

const nameMap: IConformanceNameMap = {
  clientOptions: [
    { neutral: 'api_key', target: 'apiKey' },
    { neutral: 'base_url', target: 'baseURL' },
  ],
  requestOptions: [{ neutral: 'max_retries', target: 'maxRetries' }],
  methods: [
    accountsRetrieve,
    {
      neutral: 'cards.retrieve',
      memberPath: ['cards', 'retrieve'],
      positionalArguments: ['account_id'],
      hasParamsArgument: true,
    },
  ],
};

/**
 * Builds the driver input for some calls.
 *
 * @param calls the scenario's calls
 * @param clientOptions the client options by neutral name
 * @returns the input
 */
function inputOf(
  calls: IScenarioCall[],
  clientOptions: IJsonObject = { api_key: 'k' },
): IDriverInput {
  return {
    serverOrigin: 'http://127.0.0.1:4555',
    fixtureHostSuffix: '.conformance.invalid',
    clientOptions,
    calls,
  };
}

/**
 * A call to `accounts.retrieve` for `acc_1`.
 *
 * @param overrides fields that replace the defaults
 * @returns the call
 */
function retrieveCall(overrides: Partial<IScenarioCall> = {}): IScenarioCall {
  return {
    target: 'accounts.retrieve',
    args: { account_id: 'acc_1' },
    mode: 'await',
    ...overrides,
  };
}

beforeEach(() => {
  receivedArguments = [];
  receivedOwners = [];
  receivedOptions = [];
  builtAccounts = undefined;
});

describe('runCalls', () => {
  it("await calls retrieve('acc_1', options) without a params argument, and retrieve('acc_1', {page_size: 2}, options) with one", async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        retrieveCall({ requestOptions: { max_retries: 0 } }),
        retrieveCall({ target: 'cards.retrieve', args: { account_id: 'acc_1', page_size: 2 } }),
      ]),
    );

    expect(receivedOptions).toEqual([{ apiKey: 'k' }]);
    expect(receivedArguments).toEqual([
      ['acc_1', { maxRetries: 0 }],
      ['acc_1', { page_size: 2 }, {}],
    ]);
    expect(report).toEqual({
      outcomes: [{ result: accountResult }, { result: accountResult }],
      faults: [],
    });
  });

  it('calls the method on its owning resource', async () => {
    await runCalls({ default: Acme }, nameMap, inputOf([retrieveCall()]));

    expect(receivedOwners).toEqual([builtAccounts]);
    expect(receivedOwners[0]).toBe(builtAccounts);
  });

  it('an awaited undefined is reported as null', async () => {
    const report = await runCalls({ default: AcmeEmpty }, nameMap, inputOf([retrieveCall()]));

    expect(report.outcomes).toEqual([{ result: null }]);
  });

  it('a rejected call is an error outcome, classified by kind', async () => {
    const report = await runCalls({ default: AcmeFailing }, nameMap, inputOf([retrieveCall()]));

    expect(report.outcomes).toEqual([
      {
        error: {
          kind: ErrorKind.client,
          className: 'TypeError',
          message: 'fetch failed',
          status: null,
          requestID: null,
        },
      },
    ]);
  });

  it('a constructor that throws gives every call the error outcome, kind client, and runs no method', async () => {
    const report = await runCalls(
      { default: AcmeMissingKey },
      nameMap,
      inputOf([retrieveCall(), retrieveCall({ target: 'cards.retrieve' })]),
    );
    const error = {
      kind: ErrorKind.client,
      className: 'AcmeError',
      message: 'The ACME_API_KEY environment variable is missing or empty',
      status: null,
      requestID: null,
    };

    expect(report).toEqual({ outcomes: [{ error }, { error }], faults: [] });
    expect(receivedArguments).toEqual([]);
  });

  it('an unknown target is a fault, and no method runs', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ target: 'accounts.nope' })]),
    );

    expect(report.faults).toEqual(["call 0: unknown target 'accounts.nope'"]);
    expect(report.outcomes).toEqual([{}]);
    expect(receivedArguments).toEqual([]);
  });

  it('a faulted call reports {} and the calls after it still run', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ target: 'accounts.nope' }), retrieveCall()]),
    );

    expect(report.outcomes).toEqual([{}, { result: accountResult }]);
    expect(receivedArguments).toEqual([['acc_1', {}]]);
  });

  it('a member path the SDK lacks is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      { ...nameMap, methods: [{ ...accountsRetrieve, memberPath: ['accounts', 'missing'] }] },
      inputOf([retrieveCall()]),
    );

    expect(report.faults).toEqual([
      "call 0: the SDK has no method accounts.missing for target 'accounts.retrieve'",
    ]);
    expect(report.outcomes).toEqual([{}]);
  });

  it('an unknown request option is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ requestOptions: { retries: 1 } })]),
    );

    expect(report.faults).toEqual(["call 0: unknown request option 'retries'"]);
    expect(report.outcomes).toEqual([{}]);
    expect(receivedArguments).toEqual([]);
  });

  it('an unknown client option is a fault, and no client is built and no call runs', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall()], { api_key: 'k', region: 'eu' }),
    );

    expect(report).toEqual({ outcomes: [{}], faults: ["unknown client option 'region'"] });
    expect(receivedOptions).toEqual([]);
  });

  it('a mode this driver does not run yet is a fault', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([retrieveCall({ mode: 'pages' })]),
    );

    expect(report.faults).toEqual(["call 0: mode 'pages' is not available in this driver"]);
    expect(report.outcomes).toEqual([{}]);
  });
});
