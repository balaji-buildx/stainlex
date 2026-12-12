import { isJsonObject } from '@stainlex/config';
import type { ISpecDocument, SpecPointerService } from '@stainlex/openapi';

import type { IOperationReference } from '../interfaces/i-operation-reference.js';

/** One path template of the spec, ready to match. */
interface IPathTemplate {
  template: string;
  pattern: RegExp;
  literalSegments: number;
}

/**
 * Finds the spec operation a request step belongs to (appendix A.6): its method and its path, base URL stripped,
 * against the spec's path templates.
 */
export class OperationMatchService {
  /** @param pointers - the one shared pointer service, which formats the operation's spec pointer. */
  constructor(private readonly pointers: SpecPointerService) {}

  /**
   * Matches one request to an operation.
   *
   * @remarks
   * `{name}` stands for one or more characters up to the next `/`. When several templates match, the one with the
   * most literal segments wins, so `/cards/mine` beats `/cards/{card_id}`.
   *
   * @param spec - the loaded spec.
   * @param method - the HTTP method, any letter case.
   * @param path - the path with the base URL and the query removed, such as `/cards/abc`.
   * @returns the operation's reference; `null` when no path template and method match.
   */
  match(spec: ISpecDocument, method: string, path: string): IOperationReference | null {
    const verb = method.toLowerCase();
    const paths = spec.bundledDocument.paths;
    const candidates = Object.entries(isJsonObject(paths) ? paths : {})
      .filter(
        ([template, item]) =>
          !template.startsWith('x-') && isJsonObject(item) && Object.hasOwn(item, verb),
      )
      .map(([template]) => this.compile(template))
      .filter(({ pattern }) => pattern.test(path))
      .sort((left, right) => right.literalSegments - left.literalSegments);
    const best = candidates[0];
    return best === undefined
      ? null
      : { specPointer: this.pointers.format(['paths', best.template, verb]) };
  }

  /** A path template as an anchored pattern, `{name}` becoming one non-empty segment part. */
  private compile(template: string): IPathTemplate {
    const parts = template.split(/(\{[^}]+\})/u);
    const source = parts
      .map((part) =>
        /^\{[^}]+\}$/u.test(part) ? '[^/]+' : part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'),
      )
      .join('');
    return {
      template,
      pattern: new RegExp(`^${source}/?$`, 'u'),
      literalSegments: template.split('/').filter((segment) => !segment.includes('{')).length,
    };
  }
}
