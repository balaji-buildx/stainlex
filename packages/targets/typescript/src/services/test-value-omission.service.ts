import { TestValueKind } from '../enums/test-value-kind.enum.js';
import type { ITestListValue } from '../interfaces/i-test-list-value.js';
import type { ITestObjectValue } from '../interfaces/i-test-object-value.js';
import type { ITestValueEntry } from '../interfaces/i-test-value-entry.js';
import type { ITestValueOutcome } from '../interfaces/i-test-value-outcome.js';
import type { TestValue } from '../interfaces/i-test-value.js';

/**
 * Takes the values with no valid derivation out of a test value (T11, D4): each is left out with
 * its nearest optional entry, and one that no optional entry holds blocks the whole value, which
 * the caller leaves out (an optional parameter) or turns into a skipped test.
 *
 * @remarks
 * The rule is stainlex's own, UNCONFIRMED against Stainless (ruling T11, 2026-11-05). An entry is
 * optional when `ITestValueEntry.isOptional` says so: only in the test with optional params, and
 * never for a required property. A list holds no optional entry, so a value it holds blocks it.
 */
export class TestValueOmissionService {
  /**
   * Prunes a value.
   *
   * @param value - the derived value.
   * @returns the value with every optional entry that holds a value with no derivation left out,
   *   those entries, and the values that block it; the result is `null` when any blocks it.
   */
  pruneValue(value: TestValue): ITestValueOutcome<TestValue | null> {
    switch (value.kind) {
      case TestValueKind.scalar:
      case TestValueKind.ambiguous:
        return { result: value, leftOut: [], blocking: [] };
      case TestValueKind.omitted:
        return { result: null, leftOut: [], blocking: [value] };
      case TestValueKind.list:
        return this.pruneList(value);
      case TestValueKind.object:
        return this.pruneObject(value);
    }
  }

  /**
   * Prunes an object's entries, as `pruneValue` does a value: an optional entry that is blocked is
   * left out; a required one blocks the object.
   *
   * @param object - the object.
   * @returns the object with what is left of its entries, or `null` when a required entry is blocked.
   */
  pruneObject(object: ITestObjectValue): ITestValueOutcome<ITestObjectValue | null> {
    const outcome: ITestValueOutcome<ITestValueEntry[]> = { result: [], leftOut: [], blocking: [] };
    for (const entry of object.entries) {
      const { result, leftOut, blocking } = this.pruneValue(entry.value);
      outcome.leftOut.push(...leftOut);
      const [cause] = blocking;
      if (result !== null) {
        outcome.result.push({ ...entry, value: result });
      } else if (entry.isOptional && cause !== undefined) {
        outcome.leftOut.push({ wireName: entry.wireName, cause });
      } else {
        outcome.blocking.push(...blocking);
      }
    }
    const { leftOut, blocking } = outcome;
    return blocking.length > 0
      ? { result: null, leftOut, blocking }
      : { result: { ...object, entries: outcome.result }, leftOut, blocking };
  }

  /** Prunes a list's items; any blocked item blocks the list. */
  private pruneList(list: ITestListValue): ITestValueOutcome<TestValue | null> {
    const items = list.items.map((item) => this.pruneValue(item));
    const leftOut = items.flatMap((item) => item.leftOut);
    const blocking = items.flatMap((item) => item.blocking);
    const kept = items.flatMap(({ result }) => (result === null ? [] : [result]));
    return blocking.length > 0
      ? { result: null, leftOut, blocking }
      : { result: { ...list, items: kept }, leftOut, blocking };
  }
}
