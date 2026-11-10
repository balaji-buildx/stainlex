import type { IOpenApiDocument, IPointerPositionIndex } from '@stainlex/openapi';
import { toPropertySnakeName } from '@stainlex/sdk-model';

import type { IGuessedOperation } from '../interfaces/i-guessed-operation.js';
import type { IGuessedResource } from '../interfaces/i-guessed-resource.js';
import type { IResourceGuess } from '../interfaces/i-resource-guess.js';
import type { IWalkedOperation } from '../interfaces/i-walked-operation.js';
import type { SpecWalkService } from './spec-walk.service.js';

/**
 * Groups a spec's operations into the resource tree `init` proposes (F9 "Resources and methods").
 */
export class ResourceGuessService {
  public constructor(private readonly specWalkService: SpecWalkService) {}

  /**
   * Strips the shared path prefix, then places each operation: by its first literal segment, with
   * further literal segments as nested subresources; with none, by its first tag; with no tag, as a
   * top-level method.
   *
   * Two details are stainlex's own choices, not F9's (F9 note, 2026-11-11): the prefix strip never
   * removes a path's last literal segment, and resources are listed in the order the sorted walk first
   * meets them.
   *
   * @param document - the typed spec the OpenAPI loader returned.
   * @param positions - the loader's positions, so each operation carries its spec location.
   * @returns the resource tree, and the operations left out of it because their only response is
   *   `default` (they have no success response to type). Two runs over the same spec, however its keys are ordered, give the
   *   same tree.
   */
  public guess(
    document: IOpenApiDocument,
    positions: IPointerPositionIndex | null = null,
  ): IResourceGuess {
    const listed = this.specWalkService.listOperations(document, positions);
    const walked = listed.filter((operation) => !this.hasOnlyDefaultResponse(operation));
    const prefixLength = this.measureSharedPrefix(walked);
    const guess: IResourceGuess = {
      resources: [],
      topLevelOperations: [],
      unspecifiedOperations: listed.filter((operation) => this.hasOnlyDefaultResponse(operation)),
    };
    for (const operation of walked) {
      const segments = this.splitPath(operation.path);
      const literalNames = segments
        .slice(prefixLength)
        .filter((segment) => !this.isParameter(segment))
        .map(toPropertySnakeName)
        .filter((name) => name !== '');
      const placed: IGuessedOperation = {
        ...operation,
        isItem: this.isParameter(segments.at(-1) ?? ''),
        lastLiteralSegment: literalNames.at(-1) ?? null,
      };
      const resourcePath = this.resolveResourcePath(literalNames, operation);
      if (resourcePath.length === 0) {
        guess.topLevelOperations.push(placed);
      } else {
        this.placeOperation(guess.resources, resourcePath, placed);
      }
    }
    return guess;
  }

  /** Whether the operation's one declared response is `default`. */
  private hasOnlyDefaultResponse({ operation }: IWalkedOperation): boolean {
    const statuses = Object.keys(operation.responses ?? {});
    return statuses.length === 1 && statuses[0] === 'default';
  }

  /**
   * Counts the leading literal segments every path shares (`/v1`, `/api`), never so many that a path
   * is left with no literal segment: `/v1/accounts` alone strips `/v1`, not `/v1/accounts`. The cap is
   * a stainlex choice (F9 note, 2026-11-11).
   */
  private measureSharedPrefix(walked: IWalkedOperation[]): number {
    const paths = walked.map((operation) => this.splitPath(operation.path));
    const leads = paths.map((segments) => this.takeLiteralLead(segments));
    const [firstLead] = leads;
    if (firstLead === undefined) {
      return 0;
    }
    let shared = 0;
    while (
      leads.every((lead) => lead[shared] !== undefined && lead[shared] === firstLead[shared])
    ) {
      shared += 1;
    }
    const smallestLiteralCount = Math.min(
      ...paths.map((segments) => segments.filter((segment) => !this.isParameter(segment)).length),
    );
    return Math.max(0, Math.min(shared, smallestLiteralCount - 1));
  }

  /** The resource names an operation nests under: its literal segments, else its first tag. */
  private resolveResourcePath(literalNames: string[], operation: IWalkedOperation): string[] {
    if (literalNames.length > 0) {
      return literalNames;
    }
    const firstTag = toPropertySnakeName(operation.operation.tags?.[0] ?? '');
    return firstTag === '' ? [] : [firstTag];
  }

  /** Adds the operation to the resource at `names`, creating each missing resource in first-met order. */
  private placeOperation(
    level: IGuessedResource[],
    [name, ...deeperNames]: string[],
    placed: IGuessedOperation,
  ): void {
    if (name === undefined) {
      return;
    }
    let resource = level.find((candidate) => candidate.name === name);
    if (resource === undefined) {
      resource = { name, operations: [], subresources: [] };
      level.push(resource);
    }
    if (deeperNames.length === 0) {
      resource.operations.push(placed);
    } else {
      this.placeOperation(resource.subresources, deeperNames, placed);
    }
  }

  /** Splits a path into its non-empty segments. */
  private splitPath(path: string): string[] {
    return path.split('/').filter((segment) => segment !== '');
  }

  /** The segments before the first parameter segment. */
  private takeLiteralLead(segments: string[]): string[] {
    const firstParameter = segments.findIndex((segment) => this.isParameter(segment));
    return firstParameter === -1 ? segments : segments.slice(0, firstParameter);
  }

  /** Whether a segment is a path parameter: any segment holding a `{`. */
  private isParameter(segment: string): boolean {
    return segment.includes('{');
  }
}
