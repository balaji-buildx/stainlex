import { CredentialRole, type ISdkModel, SecuritySchemeKind } from '@stainlex/sdk-model';

import type { IBasicSchemeVariant } from './i-basic-scheme-variant.js';
import { buildConformanceFixtureModel } from './fixture-model.js';
import {
  toModelReference,
  withPythonPackage,
} from '../src/services/python-fixture.spec-support.js';

/**
 * Builds a conformance authentication fixture's SDK model for the Python writer.
 *
 * @remarks
 * Two things of the fixtures, written for TypeScript, are not the credentials' business, so the model
 * is changed instead of lifting a refusal that is another task's:
 * - `list` and `search` of `auth` answer an array, which the skeleton does not write, so they answer
 *   the `Record` model like `retrieve` does;
 * - `auth-oauth` sets `client_settings.idempotency`, an idempotency header being a later task's, so
 *   it is left out.
 *
 * @param name - `auth`, `auth-legacy` or `auth-oauth`.
 * @returns the model, with the Python package `acme`.
 */
export async function buildAuthFixtureModel(name: string): Promise<ISdkModel> {
  const model = withPythonPackage(await buildConformanceFixtureModel(name), 'acme');
  return {
    ...model,
    client: { ...model.client, idempotencyHeader: null },
    resources: model.resources.map((resource) => ({
      ...resource,
      methods: resource.methods.map((method) => ({
        ...method,
        responseType: toModelReference('Record'),
      })),
    })),
  };
}

/**
 * Turns a model's per-endpoint security off, as an older edition does: every credential set is sent on
 * every request (F11 contract 4).
 *
 * @param model - an authentication fixture's model.
 * @returns the model without per-endpoint security.
 */
export function withoutPerEndpointSecurity(model: ISdkModel): ISdkModel {
  return { ...model, client: { ...model.client, isPerEndpointSecurity: false } };
}

/**
 * Turns the `auth-legacy` model's bearer scheme into HTTP Basic, supplied by `username` and `password`
 * options, and drops its API key.
 *
 * @param model - the `auth-legacy` model.
 * @param variant - the scheme's keyword and whether its pair is left unencoded.
 * @returns the model with one basic scheme.
 */
export function withBasicScheme(model: ISdkModel, variant: IBasicSchemeVariant): ISdkModel {
  const option = model.client.options.find(({ name }) => name === 'bearer_token');
  const scheme = model.client.securitySchemes.find(({ name }) => name === 'BearerAuth');
  if (option === undefined || scheme === undefined) {
    throw new Error('the auth-legacy fixture has a bearer scheme and its token option');
  }
  return {
    ...model,
    client: {
      ...model.client,
      options: [
        { ...option, name: 'username', credentialRole: CredentialRole.username },
        { ...option, name: 'password', credentialRole: CredentialRole.password },
      ],
      securitySchemes: [{ ...scheme, kind: SecuritySchemeKind.basic, ...variant }],
    },
  };
}
