import type { IMethodModel, IResourceModel, ISdkModel } from '@stainlex/sdk-model';

import type { IOperationEntry } from '../interfaces/i-operation-entry.js';
import { OperationUnknownException } from '../exceptions/operation-unknown.exception.js';

const nearestLimit = 3;

/**
 * Finds the SDK method a `call` names (F48, appendix A.2).
 */
export class OperationLookupService {
  /**
   * Finds one method by its dotted path: the resource names, nested through `subresources`, then the method name.
   *
   * @param model - the SDK model.
   * @param call - the path as written, such as `cards.retrieve` or `accounts.cards.list`.
   * @returns the method.
   * @throws OperationUnknownException when the model has no such method; it names the nearest operations.
   */
  requireMethod(model: ISdkModel, call: string): IMethodModel {
    const known = this.listOperations(model);
    const found = known.find((operation) => operation.path === call);
    if (found === undefined) {
      throw new OperationUnknownException(
        call,
        this.nearest(
          known.map(({ path }) => path),
          call,
        ),
      );
    }
    return found.method;
  }

  /** Every method with its dotted path, depth first in the model's order. */
  private listOperations(model: ISdkModel): IOperationEntry[] {
    const walk = (resource: IResourceModel, prefix: string): IOperationEntry[] => {
      const here = `${prefix}${resource.name}`;
      return [
        ...resource.methods.map((method) => ({ path: `${here}.${method.name}`, method })),
        ...resource.subresources.flatMap((child) => walk(child, `${here}.`)),
      ];
    };
    return model.resources.flatMap((resource) => walk(resource, ''));
  }

  /** The names within a third of the call's length in edits, nearest first, at most three. */
  private nearest(names: readonly string[], call: string): string[] {
    const reach = Math.max(2, Math.ceil(call.length / 3));
    const distances = new Map(names.map((name) => [name, this.editDistance(name, call)]));
    return names
      .filter((name) => (distances.get(name) ?? reach + 1) <= reach)
      .sort((a, b) => this.byDistance(distances, a, b))
      .slice(0, nearestLimit);
  }

  /** Nearer first; equal distances by name, so the order is deterministic. */
  private byDistance(distances: ReadonlyMap<string, number>, a: string, b: string): number {
    const difference = (distances.get(a) ?? 0) - (distances.get(b) ?? 0);
    return difference === 0 ? a.localeCompare(b) : difference;
  }

  /** The Levenshtein distance of two texts. */
  private editDistance(a: string, b: string): number {
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let row = 1; row <= a.length; row += 1) {
      const current = [row];
      for (let column = 1; column <= b.length; column += 1) {
        const substitution = (previous[column - 1] ?? 0) + (a[row - 1] === b[column - 1] ? 0 : 1);
        current.push(
          Math.min(substitution, (previous[column] ?? 0) + 1, (current[column - 1] ?? 0) + 1),
        );
      }
      previous = current;
    }
    return previous[b.length] ?? 0;
  }
}
