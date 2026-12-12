import { describe, expect, it } from 'vitest';

import { SecretShapeService } from './secret-shape.service.js';

const secretShape = new SecretShapeService();

describe('SecretShapeService', () => {
  it.each([
    'Authorization',
    'Authentication',
    'author',
    'X-API-Key',
    'apiKey',
    'api_key',
    'x-functions-key',
    'merchantKey',
    'propertyKey',
    'key',
    'password',
    'pwd',
    'pwdShort',
    'passwd',
    'passphrase',
    'credentials',
    'sessionId',
    'client_secret',
    'Set-Cookie',
  ])('knows %s as a secret name, whatever its value (fix round 4 ruling)', (name) => {
    expect(secretShape.isSecretName(name)).toBe(true);
  });

  it.each(['Content-Type', 'Accept', 'cardId', 'description', 'bypass', 'passenger'])(
    'does not know %s as a secret name',
    (name) => {
      expect(secretShape.isSecretName(name)).toBe(false);
    },
  );

  it.each([
    'Bearer abc123',
    'Basic dXNlcjpwYXNz',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
    'sk_live_51HabcdEFGH',
    'aZ3kP9xQ7mR2tW5yB8nC1vD4',
    'dXNlcjpwYXNzd29yZDEyMzQ1Ng==',
    'S3cr3t!Passw0rd#2024xyz',
  ])('knows %s as a secret value', (value) => {
    expect(secretShape.isSecretValue(value, '')).toBe(true);
  });

  it.each([
    'application/json',
    'a plain sentence with spaces in it',
    'aaaaaaaaaaaaaaaaaaaaaaaa',
    '',
    'cards.retrieve',
    'moveScreenFieldByNeighbours',
    'https://logo.clearbit.com/jira.atlassian.com?s=128',
    '{{random_int(1,20)}}',
  ])('does not know %j as a secret value', (value) => {
    expect(secretShape.isSecretValue(value, '')).toBe(false);
  });

  it.each([
    ['Content-Type', 'multipart/form-data-7Hq2Lx9Rb4'],
    ['accept', 'application/vnd.example.cards2+json'],
  ])('never judges a %s value a secret by entropy alone', (name, value) => {
    expect(secretShape.isSecretValue(value, '')).toBe(true);
    expect(secretShape.isSecretValue(value, name)).toBe(false);
  });

  it('still knows a credential under a well-known header name', () => {
    expect(secretShape.isSecretValue('Bearer abc123', 'content-type')).toBe(true);
  });
});
