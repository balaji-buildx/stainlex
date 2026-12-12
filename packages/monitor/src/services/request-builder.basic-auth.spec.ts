import { describe, expect, it } from 'vitest';

import type { IMonitorRequestConfig } from '../interfaces/i-monitor-request-config.js';
import type { IStepContext } from '../interfaces/i-step-context.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import { RequestBuilderService } from './request-builder.service.js';

/** A context whose variables hold a user and a password, and whose environment sets an authorization header. */
const context: IStepContext = {
  scope: {
    builtIns: {},
    environmentVariables: {},
    checkVariables: { userEmail: 'ada@example.test' },
    extracted: { userPassword: 'pässword' },
    environment: {},
  },
  baseUrl: null,
  environmentHeaders: { Authorization: 'Bearer from-environment' },
  defaultHeaders: {},
  defaultTimeoutMs: 5000,
  redactionSet: { secrets: [] },
  allowedHosts: [],
  apiModel: null,
  validatorSource: new AjvCompilingValidatorSource(),
  schemaCache: new Map(),
};

const request: IMonitorRequestConfig = {
  method: 'GET',
  url: 'https://api.example.test/me',
  basicAuth: { username: '{{userEmail}}', password: '{{userPassword}}' },
};

describe('RequestBuilderService, basicAuth (F48, 2026-12-12)', () => {
  it('sends Authorization: Basic of the resolved username and password, over the environment header', async () => {
    const built = await new RequestBuilderService().build(request, context);
    const expected = Buffer.from('ada@example.test:pässword', 'utf8').toString('base64');
    expect(built.request?.headers.authorization).toBe(`Basic ${expected}`);
  });

  it('lets a step header of the same name win', async () => {
    const built = await new RequestBuilderService().build(
      { ...request, headers: { Authorization: 'Bearer own' } },
      context,
    );
    expect(built.request?.headers.authorization).toBe('Bearer own');
  });

  it('sends nothing while a name in basicAuth has no value', async () => {
    const built = await new RequestBuilderService().build(
      { ...request, basicAuth: { username: '{{nobody}}', password: 'x' } },
      context,
    );
    expect(built).toEqual({ request: null, unresolvedNames: ['nobody'] });
  });
});
