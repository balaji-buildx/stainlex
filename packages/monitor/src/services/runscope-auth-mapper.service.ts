import {
  runscopeBasicAuthType,
  runscopeManualAuthTypes,
} from '../constants/runscope-environment-names.constant.js';
import type { IImportSite } from '../interfaces/i-import-site.js';
import type { IMappedValue } from '../interfaces/i-mapped-value.js';
import type { IRunscopeAuth } from '../interfaces/i-runscope-auth.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';
import type { ImportSecretService } from './import-secret.service.js';

/** The header a converted Basic auth is sent in. */
const authorizationHeader = 'Authorization';

/**
 * Maps a Runscope `auth` object, on a step or an environment, to request headers (mapping page section 7).
 *
 * @remarks
 * No credential is ever read into the result: Basic auth becomes `Authorization: Basic {{env.NAME}}`, where the
 * variable holds the encoded credential the user sets, and every other kind is `manual`. The `auth_type` key and its
 * values are UNCONFIRMED (`auth.type:*`, `shape:step.auth`).
 */
export class RunscopeAuthMapperService {
  /**
   * @param itemBuilder - builds the items.
   * @param importSecretService - names the variable the credential is read from.
   */
  constructor(
    private readonly itemBuilder: ImportItemBuilderService,
    private readonly importSecretService: ImportSecretService,
  ) {}

  /**
   * Maps one `auth` object.
   *
   * @param auth - the Runscope auth; absent or empty gives nothing.
   * @param site - the site of the `auth` object itself.
   * @param ownerName - names the variable: the test and step (`checkout step 0`) or the environment name, so one
   *   shared environment's credential keeps one name.
   * @returns the `Authorization` header for Basic auth, else `null`, with one item. The item names the variable
   *   to set, never the username or password.
   */
  mapAuth(
    auth: IRunscopeAuth | undefined,
    site: IImportSite,
    ownerName: string,
  ): IMappedValue<Record<string, string>> {
    if (auth === undefined || Object.keys(auth).length === 0) {
      return { value: null, items: [] };
    }
    const authType = auth.auth_type ?? 'unknown';
    if (authType === runscopeBasicAuthType) {
      return this.mapBasicAuth(site, ownerName);
    }
    const conversion = runscopeManualAuthTypes.get(authType);
    if (conversion === undefined) {
      const reason = `The auth type "${authType}" is not on the mapping page (shape:step.auth is UNCONFIRMED). Credentials are never copied.`;
      const action =
        'Send an Authorization header built from {{env.NAME}} values, or fetch a token in an earlier request step and extract it.';
      return { value: null, items: [this.itemBuilder.manual(site, reason, action)] };
    }
    const reason = `${conversion.reason} The auth type "${authType}" is UNCONFIRMED (auth.type:${authType}). Credentials are never copied.`;
    return { value: null, items: [this.itemBuilder.manual(site, reason, conversion.action)] };
  }

  private mapBasicAuth(site: IImportSite, ownerName: string): IMappedValue<Record<string, string>> {
    const variable = this.importSecretService.toEnvironmentName(`${ownerName} basic auth`);
    const reason = `Basic auth becomes an ${authorizationHeader} header reading {{env.${variable}}}; the username and password are never copied. The auth type "basic" and its keys are UNCONFIRMED (auth.type:basic, shape:step.auth).`;
    const action = `Set ${variable} to the base64 of the Runscope username and password joined by a colon.`;
    return {
      value: { [authorizationHeader]: `Basic {{env.${variable}}}` },
      items: [this.itemBuilder.withChanges(site, reason, action)],
    };
  }
}
