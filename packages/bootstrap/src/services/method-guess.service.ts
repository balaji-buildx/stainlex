import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import type { OperationMethod } from '@stainlex/openapi';
import { toPropertySnakeName } from '@stainlex/sdk-model';

import type { IGuessedOperation } from '../interfaces/i-guessed-operation.js';
import type { IGuessedResource } from '../interfaces/i-guessed-resource.js';
import type { IMethodGuess } from '../interfaces/i-method-guess.js';
import type { INamedMethod } from '../interfaces/i-named-method.js';
import type { INamedResource } from '../interfaces/i-named-resource.js';
import type { IResourceGuess } from '../interfaces/i-resource-guess.js';

/** The first number a colliding method name gets: `list_2` (stainlex choice). */
const firstCollisionNumber = 2;

/** What a collision warning calls the methods that belong to no resource. */
const topLevelScopeLabel = 'the top level';

/**
 * Names the methods of a guessed resource tree (F9 "Resources and methods").
 */
export class MethodGuessService {
  /**
   * Names every operation's method by REST shape, then settles duplicates.
   *
   * REST shape is F9's table: `get` on a collection is `list`, `get` on an item `retrieve`, `post` on
   * a collection `create`, `put` or `patch` on an item `update`, `delete` is `delete`; anything else is
   * the snake_cased `operationId`.
   *
   * Three details are stainlex's own choices, not F9's: an operation with no `operationId` is named
   * `<method>_<last literal segment>` (just `<method>` when the path has none); on a duplicate, the
   * first operation in walk order keeps the name and each later one falls back to its `operationId`;
   * and a method still clashing gets `_2`, `_3` appended to its shape name, in walk order.
   *
   * @param guess - the resource tree the resource guess produced.
   * @param collector - receives one `Name/Collision` warning per renamed method.
   * @returns the same tree with each operation wrapped in its named method. Two runs over the same
   *   tree give the same names.
   */
  public nameMethods(guess: IResourceGuess, collector: DiagnosticCollector): IMethodGuess {
    return {
      resources: guess.resources.map((resource) => this.nameResource(resource, [], collector)),
      topLevelMethods: this.nameScope(guess.topLevelOperations, topLevelScopeLabel, collector),
    };
  }

  /** Names one resource's methods and, recursively, its subresources'. */
  private nameResource(
    resource: IGuessedResource,
    parentNames: string[],
    collector: DiagnosticCollector,
  ): INamedResource {
    const resourceNames = [...parentNames, resource.name];
    return {
      name: resource.name,
      methods: this.nameScope(resource.operations, resourceNames.join('.'), collector),
      subresources: resource.subresources.map((subresource) =>
        this.nameResource(subresource, resourceNames, collector),
      ),
    };
  }

  /**
   * Names the operations of one scope. Every shape name is first given to the first operation that
   * has it, so a renamed duplicate can never take a name a later operation is owed.
   */
  private nameScope(
    operations: IGuessedOperation[],
    scopeLabel: string,
    collector: DiagnosticCollector,
  ): INamedMethod[] {
    const claimed = new Set<string>();
    const candidates = operations.map((operation) => {
      const shapeName = this.resolveShapeName(operation);
      const ownsName = !claimed.has(shapeName);
      claimed.add(shapeName);
      return { operation, shapeName, ownsName };
    });
    return candidates.map(({ operation, shapeName, ownsName }) => {
      if (ownsName) {
        return { name: shapeName, operation };
      }
      const name = this.resolveCollisionName(operation, shapeName, claimed);
      claimed.add(name);
      collector.add(this.toCollisionWarning(operation, shapeName, name, scopeLabel));
      return { name, operation };
    });
  }

  /** The name F9's REST-shape table gives an operation, else its fallback name. */
  private resolveShapeName(operation: IGuessedOperation): string {
    return (
      this.lookupRestShapeName(operation.method, operation.isItem) ??
      this.resolveFallbackName(operation)
    );
  }

  /** F9's REST-shape table; `null` for a method and path shape it does not name. */
  private lookupRestShapeName(method: OperationMethod, isItem: boolean): string | null {
    if (method === 'delete') {
      return 'delete';
    }
    if (method === 'get') {
      return isItem ? 'retrieve' : 'list';
    }
    if (isItem) {
      return method === 'put' || method === 'patch' ? 'update' : null;
    }
    return method === 'post' ? 'create' : null;
  }

  /** The snake_cased `operationId`; empty when the operation has none. */
  private resolveOperationIdName(operation: IGuessedOperation): string {
    return toPropertySnakeName(operation.operation.operationId ?? '');
  }

  /** The snake_cased `operationId`, else `<method>_<last literal segment>` (stainlex choice). */
  private resolveFallbackName(operation: IGuessedOperation): string {
    const operationName = this.resolveOperationIdName(operation);
    if (operationName !== '') {
      return operationName;
    }
    const { method, lastLiteralSegment } = operation;
    return lastLiteralSegment === null ? method : `${method}_${lastLiteralSegment}`;
  }

  /** The `operationId` name when it is free, else the shape name numbered from 2 until it is free. */
  private resolveCollisionName(
    operation: IGuessedOperation,
    shapeName: string,
    claimed: ReadonlySet<string>,
  ): string {
    const operationName = this.resolveOperationIdName(operation);
    if (operationName !== '' && !claimed.has(operationName)) {
      return operationName;
    }
    let number = firstCollisionNumber;
    while (claimed.has(`${shapeName}_${String(number)}`)) {
      number += 1;
    }
    return `${shapeName}_${String(number)}`;
  }

  /** The `Name/Collision` warning (F9 note 2026-11-10) for one renamed method. */
  private toCollisionWarning(
    operation: IGuessedOperation,
    shapeName: string,
    name: string,
    scopeLabel: string,
  ): IDiagnostic {
    return {
      code: 'Name/Collision',
      severity: DiagnosticSeverity.warning,
      message: `${operation.method.toUpperCase()} ${operation.path} would be named ${shapeName}, which another method of ${scopeLabel} already has, so it is named ${name}.`,
      location: { spec: operation.location, config: null, surface: null },
      target: null,
      fix: 'Rename the method under its resource in stainless.yml.',
    };
  }
}
