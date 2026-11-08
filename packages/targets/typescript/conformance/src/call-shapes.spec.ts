import { beforeEach, describe, expect, it } from 'vitest';

import { runCalls } from './call-runner';
import { ConformanceCallShape } from './conformance-call-shape';
import { ErrorKind } from './error-kind';
import type { IConformanceMethodName } from './interfaces/i-conformance-method-name';
import type { IConformanceNameMap } from './interfaces/i-conformance-name-map';
import type { IDriverInput } from './interfaces/i-driver-input';
import type { IRunEnvironment } from './interfaces/i-run-environment';
import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { SdkClientOptions } from './interfaces/i-sdk-module';
import type { IWebhookSigning } from './interfaces/i-webhook-signing';
import { computeWebhookSignature } from './webhook-signer';

/** The driver's clock in this spec, in milliseconds. */
const nowMs = 1_767_225_600_000;
/** The run's environment: a fixed clock, and an importer these calls never reach. */
const runEnvironment: IRunEnvironment = {
  runDirectory: '.',
  now: () => nowMs,
  importSdkModule: (modulePath) => Promise.reject(new Error(`no module ${modulePath}`)),
};

/** The arguments of every webhook method call, in call order. */
let receivedArguments: unknown[][];

/** The verification error `standardwebhooks` throws. */
class WebhookVerificationError extends Error {}

/** The fake SDK's `webhooks` resource: verified and unverified methods, all synchronous. */
class WebhooksResource {
  unwrap(...args: unknown[]): unknown {
    receivedArguments.push(args);
    return JSON.parse(String(args[0]));
  }

  unsafeUnwrap(...args: unknown[]): unknown {
    receivedArguments.push(args);
    return JSON.parse(String(args[0]));
  }

  refuse(...args: unknown[]): unknown {
    receivedArguments.push(args);
    throw new WebhookVerificationError('No matching signature found');
  }
}

/** The fake SDK's client class. */
class Acme {
  readonly webhooks = new WebhooksResource();

  constructor(readonly options: SdkClientOptions) {}
}

/**
 * A webhook-unwrap name-map entry, as the TypeScript writer writes it.
 *
 * @param methodName - the method's member name.
 * @param isVerified - whether it takes `{ headers, secret }` after the body.
 * @returns the entry.
 */
function webhookEntry(methodName: string, isVerified: boolean): IConformanceMethodName {
  return {
    neutral: `webhooks.${methodName}`,
    memberPath: ['webhooks', methodName],
    positionalArguments: ['body'],
    hasParamsArgument: isVerified,
    callShape: ConformanceCallShape.webhookUnwrap,
    hasRequestOptionsArgument: false,
    webSocketEntry: null,
    browserWebSocketEntry: null,
  };
}

const nameMap: IConformanceNameMap = {
  clientOptions: [],
  requestOptions: [{ neutral: 'timeout', target: 'timeout' }],
  methods: [
    webhookEntry('unwrap', true),
    webhookEntry('unsafeUnwrap', false),
    webhookEntry('refuse', true),
    {
      neutral: 'webhooks.list',
      memberPath: ['webhooks', 'unwrap'],
      positionalArguments: [],
      hasParamsArgument: false,
      callShape: ConformanceCallShape.request,
      hasRequestOptionsArgument: true,
      webSocketEntry: null,
      browserWebSocketEntry: null,
    },
  ],
};

/** A directive signed once with `valid`, ten seconds in the past. */
const signing: IWebhookSigning = {
  secret: 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw',
  payload: '{"type":"card.created"}',
  timestampOffsetSeconds: -10,
  signatures: ['valid'],
};

/**
 * Builds the driver input of some calls.
 *
 * @param calls - the calls.
 * @returns the input.
 */
function inputOf(calls: IScenarioCall[]): IDriverInput {
  return {
    serverOrigin: 'http://127.0.0.1:4555',
    fixtureHostSuffix: '.conformance.invalid',
    clientOptions: {},
    calls,
  };
}

beforeEach(() => {
  receivedArguments = [];
});

describe('runCalls, the call shapes', () => {
  it('a signed webhookUnwrap call passes body, then {headers, secret}, and no request options', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        { target: 'webhooks.unwrap', args: { secret: 'whsec_x' }, mode: 'await', webhook: signing },
      ]),
      runEnvironment,
    );
    const timestamp = nowMs / 1000 - 10;
    const signature = computeWebhookSignature(
      signing.secret,
      'msg_conformance',
      timestamp,
      signing.payload,
    );

    expect(report).toEqual({
      outcomes: [{ result: { type: 'card.created' } }],
      faults: [],
      logs: [],
    });
    expect(receivedArguments).toEqual([
      [
        signing.payload,
        {
          secret: 'whsec_x',
          headers: {
            'webhook-id': 'msg_conformance',
            'webhook-timestamp': String(timestamp),
            'webhook-signature': `v1,${signature}`,
          },
        },
      ],
    ]);
  });

  it('an unverified webhookUnwrap call passes the body alone', async () => {
    await runCalls(
      { default: Acme },
      nameMap,
      inputOf([{ target: 'webhooks.unsafeUnwrap', args: { body: '{"a":1}' }, mode: 'await' }]),
      runEnvironment,
    );

    expect(receivedArguments).toEqual([['{"a":1}']]);
  });

  it('a webhook method that throws synchronously is an error outcome, kind client', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([{ target: 'webhooks.refuse', mode: 'await', webhook: signing }]),
      runEnvironment,
    );

    expect(report).toEqual({
      outcomes: [
        {
          error: {
            kind: ErrorKind.client,
            className: 'WebhookVerificationError',
            message: 'No matching signature found',
            status: null,
            requestID: null,
            errorClass: 'webhook_verification',
          },
        },
      ],
      faults: [],
      logs: [],
    });
  });

  it.each<[string, IScenarioCall, string]>([
    [
      'request options on a webhookUnwrap target',
      { target: 'webhooks.unwrap', mode: 'await', requestOptions: { timeout: 1 } },
      "call 0: target 'webhooks.unwrap' takes no request options",
    ],
    [
      'abortAfterMs on a webhookUnwrap target, which takes no signal',
      {
        target: 'webhooks.unsafeUnwrap',
        mode: 'abortAfterMs',
        abortAfterMs: 10,
        args: { body: '1' },
      },
      "call 0: target 'webhooks.unsafeUnwrap' takes no request options, so it cannot be aborted",
    ],
    [
      'downloadToFile on a webhookUnwrap target, which takes no signal',
      { target: 'webhooks.unsafeUnwrap', mode: 'downloadToFile', args: { body: '1' } },
      "call 0: target 'webhooks.unsafeUnwrap' takes no request options, so it cannot be aborted",
    ],
    [
      'a webhook directive on a request target',
      { target: 'webhooks.list', mode: 'await', webhook: signing },
      "call 0: target 'webhooks.list' is not a webhook-unwrap method, so it takes no webhook directive",
    ],
    [
      'an unknown signature kind',
      { target: 'webhooks.unwrap', mode: 'await', webhook: { ...signing, signatures: ['forged'] } },
      "call 0: webhook signature 'forged' is not valid, stale or wrongKey",
    ],
  ])('%s is a fault, and no method runs', async (_case, call, fault) => {
    const report = await runCalls({ default: Acme }, nameMap, inputOf([call]), runEnvironment);

    expect(report).toEqual({ outcomes: [{}], faults: [fault], logs: [] });
    expect(receivedArguments).toEqual([]);
  });

  it('an unknown target is missing, and the calls after it still run', async () => {
    const report = await runCalls(
      { default: Acme },
      nameMap,
      inputOf([
        { target: 'webhooks.parse', mode: 'await' },
        { target: 'webhooks.unsafeUnwrap', args: { body: '1' }, mode: 'await' },
      ]),
      runEnvironment,
    );

    expect(report).toEqual({ outcomes: [{ missing: true }, { result: 1 }], faults: [], logs: [] });
  });
});
