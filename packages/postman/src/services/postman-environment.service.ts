import { createHash } from 'node:crypto';

import type { IEnvironmentModel, ISdkModel } from '@stainlex/sdk-model';

import {
  postmanBaseUrlVariable,
  postmanDefaultEnvironmentName,
} from '../constants/postman-environment.constant.js';
import { postmanIdNamespace } from '../constants/postman-identity.constant.js';
import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanEnvironment } from '../interfaces/i-postman-environment.js';
import type { IPostmanEnvironmentValue } from '../interfaces/i-postman-environment-value.js';
import type { IPostmanVariable } from '../interfaces/i-postman-variable.js';
import type { PostmanAuthService } from './postman-auth.service.js';

/**
 * Builds the Postman environment files of a collection (F49, design 2 §4.3, PC-10).
 *
 * @remarks
 * One environment per SDK environment, in model order, so Postman's environment switch mirrors the SDK's
 * `environment` option; with none, one named `default` from the spec's first server URL (the converter's `baseUrl`).
 * Each holds `baseUrl`, the server variables the converter made collection variables, then every auth variable,
 * written empty and `secret`. No credential value is read: not an option's default or example, and never the process
 * environment.
 */
export class PostmanEnvironmentService {
  /**
   * @param postmanAuthService - names the auth variables.
   */
  constructor(private readonly postmanAuthService: PostmanAuthService) {}

  /**
   * Builds one environment per SDK environment.
   *
   * @param collection - the collection, whose variables hold the spec's first server URL and its server variables.
   * @param model - the SDK model, whose client names the environments and the credential options.
   * @returns the environments, in model order; one named `default` when the SDK declares none.
   */
  buildEnvironments(collection: IPostmanCollection, model: ISdkModel): IPostmanEnvironment[] {
    const collectionVariables = collection.variable ?? [];
    const serverValues = collectionVariables
      .filter(({ key }) => key !== undefined && key !== postmanBaseUrlVariable)
      .map(({ key = '', value }) => this.toValue(key, typeof value === 'string' ? value : ''));
    const authValues = this.postmanAuthService
      .listAuthVariables(model)
      .map<IPostmanEnvironmentValue>(({ key }) => ({
        key,
        value: '',
        type: 'secret',
        enabled: true,
      }));
    const environments: readonly IEnvironmentModel[] =
      model.client.environments.length > 0
        ? model.client.environments
        : [this.toDefaultEnvironment(collectionVariables)];
    return environments.map(({ name, baseUrl }) => ({
      id: this.toStableId(name),
      name,
      values: [this.toValue(postmanBaseUrlVariable, baseUrl), ...serverValues, ...authValues],
      _postman_variable_scope: 'environment',
    }));
  }

  /** The environment named `default`, at the converter's `baseUrl`: the spec's first server URL. */
  private toDefaultEnvironment(
    collectionVariables: readonly IPostmanVariable[],
  ): IEnvironmentModel {
    const firstServerUrl = collectionVariables.find(
      ({ key }) => key === postmanBaseUrlVariable,
    )?.value;
    return {
      name: postmanDefaultEnvironmentName,
      baseUrl: typeof firstServerUrl === 'string' ? firstServerUrl : '',
    };
  }

  /** A configuration value: not a secret, so written as it is. */
  private toValue(key: string, value: string): IPostmanEnvironmentValue {
    return { key, value, type: 'default', enabled: true };
  }

  /**
   * The UUID version 5 (RFC 9562, SHA-1) of a name in the stainlex namespace, so one name always gives one ID.
   *
   * @remarks
   * Stand-in until task 1406's identity service, which owns UUID v5 derivation, is merged; the controller replaces this
   * with that one.
   */
  private toStableId(name: string): string {
    const namespaceBytes = Buffer.from(postmanIdNamespace.replace(/-/gu, ''), 'hex');
    const digest = createHash('sha1').update(namespaceBytes).update(name, 'utf8').digest();
    digest[6] = ((digest[6] ?? 0) & 0x0f) | 0x50;
    digest[8] = ((digest[8] ?? 0) & 0x3f) | 0x80;
    const hex = digest.subarray(0, 16).toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
}
