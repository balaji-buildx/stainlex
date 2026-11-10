import type { ISpecLocation } from '@stainlex/diagnostics';
import {
  type IOpenApiDocument,
  type IOpenApiOperation,
  type IPointerPositionIndex,
  type OperationMethod,
  pathItemMethods,
  type SpecPointerService,
} from '@stainlex/openapi';

import type { IWalkedOperation } from '../interfaces/i-walked-operation.js';
import type { IWalkedSchema } from '../interfaces/i-walked-schema.js';

/**
 * Walks a loaded spec in the one order `init` reads it in, so no map or file order reaches the
 * output (P3).
 */
export class SpecWalkService {
  /**
   * @param specPointerService - writes the JSON pointer of each operation, so the pointer syntax
   *   lives in one place (M17).
   */
  public constructor(private readonly specPointerService: SpecPointerService) {}

  /**
   * Lists every operation of `paths`, sorted by path in code-point order, then by method.
   *
   * @param document - the typed spec the OpenAPI loader returned.
   * @param positions - the loader's positions, which give each operation its spec location; `null`
   *   leaves every location `null`.
   * @returns the operations; empty when the spec has no paths. Keys that do not start with `/` (the `x-`
   *   extensions OpenAPI allows under `paths`) are skipped, and so is an operation whose only
   *   response is `default` (stainlex choice, F9 note 2026-11-11): it has no success response to
   *   type, so binding it would raise `Response/OnlyDefaultResponse` (Error) in the fresh config;
   *   F6's `Endpoint/NotConfigured` Note reports it instead. Webhooks are not walked in task 604: F9
   *   gives no webhook rule.
   */
  public listOperations(
    document: IOpenApiDocument,
    positions: IPointerPositionIndex | null = null,
  ): IWalkedOperation[] {
    const paths = document.paths ?? {};
    const operations: IWalkedOperation[] = [];
    const pathKeys = Object.keys(paths).filter((key) => key.startsWith('/'));
    for (const path of this.sortByCodePoint(pathKeys)) {
      for (const method of pathItemMethods) {
        const operation = paths[path]?.[method];
        if (operation !== undefined && !this.hasOnlyDefaultResponse(operation)) {
          operations.push({
            path,
            method,
            operation,
            location: this.locate(path, method, positions),
          });
        }
      }
    }
    return operations;
  }

  /** Where the operation sits in the spec file, or `null` when no positions were given. */
  private locate(
    path: string,
    method: OperationMethod,
    positions: IPointerPositionIndex | null,
  ): ISpecLocation | null {
    return positions?.positionOf(this.specPointerService.format(['paths', path, method])) ?? null;
  }

  /** Whether the operation's one declared response is `default`. */
  private hasOnlyDefaultResponse(operation: IOpenApiOperation): boolean {
    const statuses = Object.keys(operation.responses ?? {});
    return statuses.length === 1 && statuses[0] === 'default';
  }

  /**
   * Lists every component schema, sorted by component name in code-point order.
   *
   * @param document - the typed spec the OpenAPI loader returned.
   * @returns the schemas; empty when the spec declares none.
   */
  public listSchemas(document: IOpenApiDocument): IWalkedSchema[] {
    const schemas = document.components?.schemas ?? {};
    return this.sortByCodePoint(Object.keys(schemas)).flatMap((name) => {
      const schema = schemas[name];
      return schema === undefined ? [] : [{ name, schema }];
    });
  }

  /**
   * Sorts names by Unicode code point. The default sort compares UTF-16 code units, which orders an
   * astral character before a high BMP one, so the names are compared by code point instead.
   */
  private sortByCodePoint(names: string[]): string[] {
    return names.sort((left, right) => this.compareByCodePoint(left, right));
  }

  /**
   * Orders two names by Unicode code point, never by locale or UTF-16 unit (P3).
   *
   * @param left - the first name.
   * @param right - the second name.
   * @returns a negative number when `left` sorts first, positive when `right` does, `0` when equal.
   */
  public compareByCodePoint(left: string, right: string): number {
    const leftPoints = Array.from(left, (char) => char.codePointAt(0) ?? 0);
    const rightPoints = Array.from(right, (char) => char.codePointAt(0) ?? 0);
    const shared = Math.min(leftPoints.length, rightPoints.length);
    for (let index = 0; index < shared; index += 1) {
      const difference = (leftPoints[index] ?? 0) - (rightPoints[index] ?? 0);
      if (difference !== 0) {
        return difference;
      }
    }
    return leftPoints.length - rightPoints.length;
  }
}
