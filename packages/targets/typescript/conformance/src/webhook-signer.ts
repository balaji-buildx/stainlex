import { createHmac } from 'node:crypto';

import type { IScenarioCall } from './interfaces/i-scenario-call';
import type { ISignedWebhook } from './interfaces/i-signed-webhook';
import type { IWebhookSigning } from './interfaces/i-webhook-signing';

/** The `webhook-id` of every signed call (MB-16). */
const webhookId = 'msg_conformance';
/** The prefix of a Standard Webhooks key whose rest is base64 (F17 contract 3). */
const base64KeyPrefix = 'whsec_';
/** The key a `wrongKey` entry signs with: fixed, so a run is repeatable, and never a scenario's. */
const wrongKey = Buffer.from('stainlex-conformance-wrong-key', 'utf8');
/** The version tag of each `webhook-signature` entry (F17 contract 4). */
const signatureVersion = 'v1';

/**
 * Reads a key's bytes as F17 contract 3 resolves them.
 *
 * @remarks
 * The directive carries no encoding, so the prefix decides: a `whsec_` key is a base64 key and any
 * other is a raw key used as its UTF-8 bytes (UNCONFIRMED harness rule; a base64 key a scenario
 * signs with is always written with its prefix).
 *
 * @param secret - the key as the scenario gives it.
 * @returns the HMAC key bytes.
 */
function readKeyBytes(secret: string): Buffer {
  return secret.startsWith(base64KeyPrefix)
    ? Buffer.from(secret.slice(base64KeyPrefix.length), 'base64')
    : Buffer.from(secret, 'utf8');
}

/**
 * Signs `<id>.<timestamp>.<payload>` with HMAC-SHA256 (F17 contract 4).
 *
 * @param key - the key bytes.
 * @param id - the `webhook-id`.
 * @param timestamp - the signed timestamp, in seconds.
 * @param payload - the raw body.
 * @returns the signature, base64.
 */
function signContent(key: Buffer, id: string, timestamp: number, payload: string): string {
  return createHmac('sha256', key).update(`${id}.${timestamp}.${payload}`).digest('base64');
}

/**
 * Computes one Standard Webhooks signature, without its `v1,` tag.
 *
 * @param secret - the key: `whsec_` and base64, or raw (see {@link readKeyBytes}).
 * @param id - the `webhook-id`.
 * @param timestamp - the `webhook-timestamp`, in seconds.
 * @param payload - the raw body.
 * @returns the base64 HMAC-SHA256 of `<id>.<timestamp>.<payload>`.
 */
export function computeWebhookSignature(
  secret: string,
  id: string,
  timestamp: number,
  payload: string,
): string {
  return signContent(readKeyBytes(secret), id, timestamp, payload);
}

/**
 * Computes one `webhook-signature` entry.
 *
 * @param kind - `valid` (the secret, the header's timestamp), `stale` (the secret, one second
 *   earlier) or `wrongKey` (a fixed other key, the header's timestamp).
 * @param signing - the directive.
 * @param timestamp - the header's timestamp, in seconds.
 * @returns the entry `v1,<sig>`, or `null` for a kind the driver does not know.
 */
function signEntry(kind: string, signing: IWebhookSigning, timestamp: number): string | null {
  const { secret, payload } = signing;
  if (kind === 'valid') {
    return `${signatureVersion},${computeWebhookSignature(secret, webhookId, timestamp, payload)}`;
  }
  if (kind === 'stale') {
    return `${signatureVersion},${computeWebhookSignature(secret, webhookId, timestamp - 1, payload)}`;
  }
  if (kind === 'wrongKey') {
    return `${signatureVersion},${signContent(wrongKey, webhookId, timestamp, payload)}`;
  }
  return null;
}

/**
 * Changes the body's first character by one bit, so no signature over the payload matches; an ASCII
 * first character keeps the body's length and changes exactly one byte.
 *
 * @param payload - the signed payload, at least one character (the scenario schema's rule).
 * @returns the altered body.
 */
function alterOneByte(payload: string): string {
  return `${String.fromCharCode(payload.charCodeAt(0) ^ 1)}${payload.slice(1)}`;
}

/**
 * Signs a call's webhook directive at the driver's clock (MB-16).
 *
 * @remarks
 * - `webhook-id` is `msg_conformance`; `webhook-timestamp` is the clock in whole seconds plus the
 *   directive's offset; `webhook-signature` holds one `v1,<sig>` per entry, in order, joined by spaces.
 * - The body is altered after signing when the directive says so, and `omitHeaders` drops headers
 *   last.
 *
 * @param signing - the directive.
 * @param nowMs - the driver's clock, in milliseconds since the epoch.
 * @returns the body and headers, or the fault for a signature kind the driver does not know.
 */
export function signWebhook(signing: IWebhookSigning, nowMs: number): ISignedWebhook | string {
  const timestamp = Math.floor(nowMs / 1000) + signing.timestampOffsetSeconds;
  const entries: string[] = [];
  for (const kind of signing.signatures) {
    const entry = signEntry(kind, signing, timestamp);
    if (entry === null) {
      return `webhook signature '${kind}' is not valid, stale or wrongKey`;
    }
    entries.push(entry);
  }
  const headers: Record<string, string> = {
    'webhook-id': webhookId,
    'webhook-timestamp': String(timestamp),
    'webhook-signature': entries.join(' '),
  };
  for (const name of signing.omitHeaders ?? []) {
    Reflect.deleteProperty(headers, name);
  }
  const body =
    signing.alterBodyAfterSigning === true ? alterOneByte(signing.payload) : signing.payload;
  return { body, headers };
}

/**
 * Applies a call's webhook directive: a copy of the call whose `args.body` and `args.headers` are the
 * signed body and headers, beside the call's other arguments (`secret`, for one).
 *
 * @param call - the call; never changed.
 * @param nowMs - the driver's clock, in milliseconds since the epoch.
 * @returns the call itself when it has no directive, the signed copy, or the signing fault.
 */
export function applyWebhookSigning(call: IScenarioCall, nowMs: number): IScenarioCall | string {
  if (call.webhook === undefined) {
    return call;
  }
  const signed = signWebhook(call.webhook, nowMs);
  if (typeof signed === 'string') {
    return signed;
  }
  return { ...call, args: { ...call.args, body: signed.body, headers: signed.headers } };
}
