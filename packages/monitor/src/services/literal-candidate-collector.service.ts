import type { JsonValue } from '@stainlex/config';

import {
  scriptInterpolationPattern,
  scriptLiteralPattern,
  urlUserInfoPattern,
} from '../constants/monitor-literal.constant.js';
import type { ILiteralCandidate } from '../interfaces/i-literal-candidate.js';
import type { IMonitorCheckFile } from '../interfaces/i-monitor-check-file.js';
import type { IMonitorEnvironmentsFile } from '../interfaces/i-monitor-environments-file.js';
import type { IMonitorRequestConfig } from '../interfaces/i-monitor-request-config.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';

/**
 * Lists every plain value of a monitor file that could hold a secret, with the name it is filed under and where it
 * is written.
 *
 * @remarks
 * Covers what the Runscope importer moves to `{{env.NAME}}` (design §11): variables, headers, query, form and
 * multipart values, `json` and `text` bodies, the URL's user info and query string, `with` payloads, script string
 * literals, and the environments' variables and headers.
 */
export class LiteralCandidateCollectorService {
  /**
   * Lists the candidates of a check file.
   *
   * @param file - the validated check file.
   * @returns the candidates, in file order.
   */
  collectCheck(file: IMonitorCheckFile): ILiteralCandidate[] {
    return [
      ...this.fromMap(file.variables, ['variables']),
      ...file.steps.flatMap((step, index) => this.collectStep(step, ['steps', String(index)])),
    ];
  }

  /**
   * Lists the candidates of `environments.yml`: each environment's variables and headers.
   *
   * @param file - the validated environments file.
   * @returns the candidates, in file order.
   */
  collectEnvironments(file: IMonitorEnvironmentsFile): ILiteralCandidate[] {
    return Object.entries(file.environments).flatMap(([name, environment]) => [
      ...this.fromMap(environment.variables, ['environments', name, 'variables']),
      ...this.fromMap(environment.headers, ['environments', name, 'headers']),
    ]);
  }

  private collectStep(step: IMonitorStepConfig, at: readonly string[]): ILiteralCandidate[] {
    return [
      ...(step.request === undefined ? [] : this.collectRequest(step.request, [...at, 'request'])),
      ...this.fromJson(step.with, 'with', [...at, 'with']),
      ...this.fromScript(step.scripts?.before, [...at, 'scripts', 'before']),
      ...this.fromScript(step.scripts?.after, [...at, 'scripts', 'after']),
    ];
  }

  private collectRequest(
    request: IMonitorRequestConfig,
    at: readonly string[],
  ): ILiteralCandidate[] {
    const parts = (request.multipart ?? []).map((part, index) => ({
      name: part.name,
      value: part.value,
      segments: [...at, 'multipart', String(index), 'value'],
    }));
    return [
      ...this.fromMap(request.headers, [...at, 'headers']),
      ...this.fromMap(request.query, [...at, 'query']),
      ...this.fromMap(request.form, [...at, 'form']),
      ...parts,
      ...this.fromUrl(request.url, [...at, 'url']),
      ...this.fromJson(request.json, 'json', [...at, 'json']),
      ...(request.text === undefined
        ? []
        : [{ name: 'text', value: request.text, segments: [...at, 'text'] }]),
    ];
  }

  private fromMap(
    map: Readonly<Record<string, string>> | undefined,
    at: readonly string[],
  ): ILiteralCandidate[] {
    return Object.entries(map ?? {}).map(([name, value]) => ({
      name,
      value,
      segments: [...at, name],
    }));
  }

  /** Every string leaf of a JSON value, filed under the nearest object key above it. */
  private fromJson(
    value: JsonValue | undefined,
    name: string,
    at: readonly string[],
  ): ILiteralCandidate[] {
    if (typeof value === 'string') {
      return [{ name, value, segments: at }];
    }
    if (typeof value !== 'object' || value === null) {
      return [];
    }
    const isArray = Array.isArray(value);
    return Object.entries(value).flatMap(([key, member]) =>
      this.fromJson(member, isArray ? name : key, [...at, key]),
    );
  }

  /** The user-info password and each `name=value` pair of the query string of a URL. */
  private fromUrl(url: string | undefined, at: readonly string[]): ILiteralCandidate[] {
    if (url === undefined) {
      return [];
    }
    const password = urlUserInfoPattern.exec(url)?.[3];
    const query = url.split('#')[0]?.split('?').slice(1).join('?') ?? '';
    const pairs = query
      .split('&')
      .filter((pair) => pair.includes('='))
      .map((pair) => ({
        name: pair.slice(0, pair.indexOf('=')),
        value: pair.slice(pair.indexOf('=') + 1),
        segments: at,
      }));
    return password === undefined
      ? pairs
      : [{ name: 'password', value: password, segments: at }, ...pairs];
  }

  /**
   * Each string literal of a script, by its text alone: a script has no name to file it under. A template literal
   * gives each chunk between its `${…}` parts, and the string literals inside those parts.
   */
  private fromScript(source: string | undefined, at: readonly string[]): ILiteralCandidate[] {
    return [...(source ?? '').matchAll(scriptLiteralPattern)].flatMap((match) => {
      if (match[3] === undefined) {
        return [{ name: '', value: match[1] ?? match[2] ?? '', segments: at }];
      }
      return match[3]
        .split(scriptInterpolationPattern)
        .flatMap((chunk, index) =>
          index % 2 === 0 ? [{ name: '', value: chunk, segments: at }] : this.fromScript(chunk, at),
        );
    });
  }
}
