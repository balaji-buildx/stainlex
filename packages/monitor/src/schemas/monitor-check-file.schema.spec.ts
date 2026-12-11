import { Ajv, type ErrorObject } from 'ajv';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import { monitorCheckFileSchema } from './monitor-check-file.schema.js';

/** The F48 example check, as the spec page writes it. */
const f48Example = `
name: checkout-api
schedule: { every: 1m }
notify: failures
environment: production
retries: 1
steps:
  - call: cards.retrieve
    with: { cardId: "{{cardId}}" }
    timeoutMs: 5000
    assert:
      - { source: status, is: equals, value: 200 }
      - { source: responseTime, is: lessThan, value: 800 }
      - { matchesSchema: true }
    extract:
      - { from: json, path: "$.owner.id", as: ownerId }
  - pause: 2s
  - request: { method: GET, url: "{{baseUrl}}/owners/{{ownerId}}",
               headers: { Authorization: "Bearer {{env.API_TOKEN}}" } }
    assert:
      - { source: json, path: "$.id", is: equals, value: "{{ownerId}}" }
`;

/** The same Ajv options the config package uses. */
const validate = new Ajv({ allErrors: true, allowUnionTypes: true }).compile<IMonitorCheckFile>(
  monitorCheckFileSchema,
);

/** Validates a check built from a YAML text and returns the Ajv errors. */
const errorsOf = (yamlText: string): ErrorObject[] => {
  validate(parse(yamlText));
  return validate.errors ?? [];
};

describe('monitorCheckFileSchema', () => {
  it('accepts the F48 example check', () => {
    expect(validate(parse(f48Example))).toBe(true);
  });

  it('refuses a step with both request and call', () => {
    const errors = errorsOf(`
name: a
steps:
  - request: { method: GET, path: /x }
    call: cards.retrieve
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0', keyword: 'oneOf' }),
    );
  });

  it('refuses an unknown key with its path', () => {
    const errors = errorsOf(`
name: a
steps:
  - call: cards.retrieve
    asert: []
`);
    expect(errors).toContainEqual(
      expect.objectContaining({
        instancePath: '/steps/0',
        keyword: 'additionalProperties',
        params: { additionalProperty: 'asert' },
      }),
    );
  });

  it('refuses value on isNull', () => {
    const errors = errorsOf(`
name: a
steps:
  - call: cards.retrieve
    assert:
      - { source: json, path: "$.x", is: isNull, value: null }
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0/assert/0/value', keyword: 'false schema' }),
    );
  });

  it('refuses a pause of 181s', () => {
    const errors = errorsOf(`
name: a
steps:
  - pause: 181s
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0/pause', keyword: 'pattern' }),
    );
  });

  it('refuses a header assertion without name', () => {
    const errors = errorsOf(`
name: a
steps:
  - call: cards.retrieve
    assert:
      - { source: header, is: equals, value: x }
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0/assert/0', keyword: 'required' }),
    );
  });

  it('refuses a json extraction without path', () => {
    const errors = errorsOf(`
name: a
steps:
  - call: cards.retrieve
    extract:
      - { from: json, as: ownerId }
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0/extract/0', keyword: 'required' }),
    );
  });

  it('refuses path on a status extraction', () => {
    const errors = errorsOf(`
name: a
steps:
  - call: cards.retrieve
    extract:
      - { from: status, path: "$.x", as: code }
`);
    expect(errors).toContainEqual(
      expect.objectContaining({ instancePath: '/steps/0/extract/0/path', keyword: 'false schema' }),
    );
  });
});
