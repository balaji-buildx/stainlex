import type { IDiagnostic } from '@stainlex/diagnostics';
import type { ISdkModel } from '@stainlex/sdk-model';

import type { IPostmanMethodEntry } from '../interfaces/i-postman-method-entry.js';
import type { PostmanRequestMatchService } from './postman-request-match.service.js';

/**
 * Lists the SDK methods the collection holds (F49 design §3.2, PC-3).
 *
 * @remarks
 * Stand-in for task 1404 (signatures only): the controller keeps 1404's version at merge.
 */
export class PostmanMethodIndexService {
  /**
   * @param _requestMatchService - keys each method.
   */
  constructor(private readonly _requestMatchService: PostmanRequestMatchService) {}

  /**
   * Lists the kept methods in walk order, client methods last.
   *
   * @param _model - the SDK model.
   * @param _enabledTargets - the config's targets without `skip: true`.
   * @returns the entries.
   */
  listKeptMethods(_model: ISdkModel, _enabledTargets: readonly string[]): IPostmanMethodEntry[] {
    throw new Error('PostmanMethodIndexService is a stand-in for task 1404.');
  }

  /**
   * The Notes for the WebSocket methods the collection leaves out.
   *
   * @param _model - the SDK model.
   * @returns one Note per WebSocket method.
   */
  listWebSocketDiagnostics(_model: ISdkModel): IDiagnostic[] {
    throw new Error('PostmanMethodIndexService is a stand-in for task 1404.');
  }
}
