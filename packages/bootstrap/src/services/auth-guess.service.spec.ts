import { createConfigModule } from '@stainlex/config';
import type { IOpenApiDocument, IOpenApiServer } from '@stainlex/openapi';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import type { IAuthGuessInput } from '../interfaces/i-auth-guess-input.js';
import { AuthGuessService } from './auth-guess.service.js';

const authGuessService = new AuthGuessService(
  createConfigModule(createSourcePositionsModule().yamlSourceService).editionService,
);

const noInput: IAuthGuessInput = { org: null, targets: [] };

/** Builds a document with the schemes and servers given. */
function documentOf(
  title: string,
  schemes: NonNullable<IOpenApiDocument['components']>['securitySchemes'] = {},
  servers: IOpenApiServer[] = [],
): IOpenApiDocument {
  return { openapi: '3.1.0', info: { title }, components: { securitySchemes: schemes }, servers };
}

const apiKeyScheme = { type: 'apiKey', in: 'header', name: 'X-Api-Key' };

describe('AuthGuessService', () => {
  it('derives SWAGGER_PETSTORE_API_KEY from the title', () => {
    const guess = authGuessService.guess(
      documentOf('Swagger Petstore', { api_key: apiKeyScheme }),
      noInput,
    );

    expect(guess.clientOptions.api_key).toEqual({
      type: 'string',
      read_env: 'SWAGGER_PETSTORE_API_KEY',
      auth: { security_scheme: 'api_key', role: 'value' },
    });
  });

  it('lets --org acme give ACME_API_KEY', () => {
    const guess = authGuessService.guess(
      documentOf('Swagger Petstore', { api_key: apiKeyScheme }),
      {
        org: 'acme',
        targets: [],
      },
    );

    expect(guess.clientOptions.api_key?.read_env).toBe('ACME_API_KEY');
  });

  it('names undescribed servers environment_1 and environment_2, the first the default', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', {}, [{ url: 'https://a.example.com' }, { url: 'https://b.example.com' }]),
      noInput,
    );

    expect(Object.entries(guess.environments)).toEqual([
      ['environment_1', 'https://a.example.com'],
      ['environment_2', 'https://b.example.com'],
    ]);
  });

  it('names a described server from its description and keeps the spec order', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', {}, [
        { url: 'https://z.example.com', description: 'Production' },
        { url: 'https://a.example.com', description: 'Sandbox EU' },
      ]),
      noInput,
    );

    expect(Object.keys(guess.environments)).toEqual(['production', 'sandbox_eu']);
  });

  it('gives Basic username and password options', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', { basic: { type: 'http', scheme: 'Basic' } }),
      noInput,
    );

    expect(guess.clientOptions).toEqual({
      basic_username: {
        type: 'string',
        read_env: 'ACME_BASIC_USERNAME',
        auth: { security_scheme: 'basic', role: 'username' },
      },
      basic_password: {
        type: 'string',
        read_env: 'ACME_BASIC_PASSWORD',
        auth: { security_scheme: 'basic', role: 'password' },
      },
    });
  });

  it('gives OAuth2 client credentials client_id and client_secret options', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', {
        oauth: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: '/t' } } },
      }),
      noInput,
    );

    expect(Object.values(guess.clientOptions).map((option) => option.auth?.role)).toEqual([
      'client_id',
      'client_secret',
    ]);
  });

  it('gives an OAuth2 flow that generates nothing a single value option', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', {
        oauth: { type: 'oauth2', flows: { implicit: { authorizationUrl: '/a' } } },
      }),
      noInput,
    );

    expect(Object.keys(guess.clientOptions)).toEqual(['oauth']);
  });

  it('lists schemes in code-point order, so B comes before a', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', { a: apiKeyScheme, B: apiKeyScheme }),
      noInput,
    );

    expect(Object.keys(guess.clientOptions)).toEqual(['b', 'a']);
  });

  it('suffixes an option name an earlier scheme took', () => {
    const guess = authGuessService.guess(
      documentOf('Acme', { ApiKey: apiKeyScheme, api_key: apiKeyScheme }),
      noInput,
    );

    expect(Object.keys(guess.clientOptions)).toEqual(['api_key', 'api_key_2']);
  });

  it('writes the newest top-level and per-target editions', () => {
    const { editionService } = createConfigModule(createSourcePositionsModule().yamlSourceService);
    const guess = authGuessService.guess(documentOf('Acme'), {
      org: null,
      targets: ['typescript', 'unknown-target'],
    });

    expect(guess.editions).toEqual({
      topLevel: editionService.newestEdition('topLevel'),
      byTarget: [{ target: 'typescript', edition: editionService.newestEdition('typescript') }],
    });
    expect(guess.editions.topLevel).toBe('2026-05-06');
  });

  it('gives byte-identical results on two runs', () => {
    const document = documentOf('Acme', { a: apiKeyScheme }, [{ url: 'https://a.example.com' }]);

    expect(JSON.stringify(authGuessService.guess(document, noInput))).toBe(
      JSON.stringify(authGuessService.guess(document, noInput)),
    );
  });
});
