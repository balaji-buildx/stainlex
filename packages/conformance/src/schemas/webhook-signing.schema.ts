import type { SchemaObject } from 'ajv';

import { WebhookSignatureKind } from '../enums/webhook-signature-kind.enum.js';

/** The Standard Webhooks headers a signed call carries, any of which `omitHeaders` may leave out (F17 contract 2). */
const webhookHeaderNames = ['webhook-id', 'webhook-timestamp', 'webhook-signature'];

/**
 * The JSON Schema of a call's `webhook` signing directive (`IWebhookSigning`, MB-16, M2b task 66).
 *
 * @remarks
 * - Closed, as every fixed-shape object in the scenario schema is.
 * - `payload` is not empty, so `alterBodyAfterSigning` always has a byte to change.
 * - `signatures` has at least one entry: a call without the signature header says so with
 *   `omitHeaders: [webhook-signature]`, never with an empty header.
 * - `omitHeaders` names only the three Standard Webhooks headers, so a misspelt name is an error at
 *   load, not a header that was never there to omit.
 * - The scenario schema allows the directive only on an `await` call whose `args` hold no `body` or
 *   `headers`, the two arguments the driver writes from it.
 */
export const webhookSigningSchema: SchemaObject = {
  type: 'object',
  additionalProperties: false,
  required: ['secret', 'payload', 'timestampOffsetSeconds', 'signatures'],
  properties: {
    secret: { type: 'string', minLength: 1 },
    payload: { type: 'string', minLength: 1 },
    timestampOffsetSeconds: { type: 'integer' },
    signatures: {
      type: 'array',
      minItems: 1,
      items: { enum: Object.values(WebhookSignatureKind) },
    },
    alterBodyAfterSigning: { const: true },
    omitHeaders: { type: 'array', items: { enum: webhookHeaderNames } },
  },
};
