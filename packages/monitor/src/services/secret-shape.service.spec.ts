import { describe, expect, it } from 'vitest';

import { SecretShapeService } from './secret-shape.service.js';

const secretShape = new SecretShapeService();

describe('SecretShapeService', () => {
  it.each(['Authorization', 'X-API-Key', 'password', 'sessionId', 'client_secret', 'Set-Cookie'])(
    'knows %s as a secret name',
    (name) => {
      expect(secretShape.isSecretName(name)).toBe(true);
    },
  );

  it.each(['Content-Type', 'Accept', 'cardId'])('does not know %s as a secret name', (name) => {
    expect(secretShape.isSecretName(name)).toBe(false);
  });

  it.each([
    'Bearer abc123',
    'Basic dXNlcjpwYXNz',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl',
    'sk_live_51HabcdEFGH',
    'aZ3kP9xQ7mR2tW5yB8nC1vD4',
  ])('knows %s as a secret value', (value) => {
    expect(secretShape.isSecretValue(value)).toBe(true);
  });

  it.each([
    'application/json',
    'a plain sentence with spaces in it',
    'aaaaaaaaaaaaaaaaaaaaaaaa',
    '',
    'cards.retrieve',
  ])('does not know %j as a secret value', (value) => {
    expect(secretShape.isSecretValue(value)).toBe(false);
  });
});
