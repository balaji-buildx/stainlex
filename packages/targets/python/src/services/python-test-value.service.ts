import { type TestValue, TestValueKind, UnwritableSdkModelException } from '@stainlex/writer-kit';

import { pythonTarget } from '../constants/python-target.constant.js';
import type { PythonNamingService } from './python-naming.service.js';

/** The file every generated upload test sends (`A tests/api_resources/beta/test_files.py:232@40155da`). */
const fileValue = 'b"Example data"';

/**
 * Writes, as Python source, the values the generated resource tests send (F35, task 474): the
 * writer-kit `TestValueDeriverService` derives each value by the rules every target shares, and
 * this service writes it, as TypeScript's `TestValueService` does for TypeScript.
 *
 * @remarks
 * A scalar is its Python literal (`True`, `False`, `None`, else its JSON text, which Python reads
 * alike for a string or a number), a file is `fileValue`, a list is `[a, b]` and an object is a
 * dict whose keys are the params `TypedDict`'s field names (`PythonNamingService.toMemberName`).
 * The same value always yields the same text (P3).
 */
export class PythonTestValueService {
  /**
   * @param pythonNamingService - names a dict key as the params `TypedDict` declares it.
   */
  constructor(private readonly pythonNamingService: PythonNamingService) {}

  /**
   * Writes a structured value as Python; an ambiguous value as the value it holds.
   *
   * @param value - the value, pruned (`TestValueOmissionService.pruneValue`).
   * @returns the value as Python source.
   * @throws UnwritableSdkModelException for a value with no derivation, which is pruned first.
   */
  writeValue(value: TestValue): string {
    switch (value.kind) {
      case TestValueKind.scalar:
        return this.writeLiteral(value.value);
      case TestValueKind.file:
        return fileValue;
      case TestValueKind.list:
        return `[${value.items.map((item) => this.writeValue(item)).join(', ')}]`;
      case TestValueKind.object: {
        const entries = value.entries.map(
          ({ wireName, value: entryValue }) =>
            `${JSON.stringify(this.pythonNamingService.toMemberName(wireName))}: ${this.writeValue(entryValue)}`,
        );
        return `{${entries.join(', ')}}`;
      }
      case TestValueKind.ambiguous:
        return this.writeValue(value.value);
      case TestValueKind.omitted:
        throw new UnwritableSdkModelException(
          pythonTarget,
          `a test value for ${value.name}`,
          'a value with no derivation is pruned before it is written, so reaching it is a bug',
        );
    }
  }

  /** Writes a JSON scalar as a Python literal: `True`, `False`, `None`, else its JSON text. */
  private writeLiteral(value: string | number | boolean | null): string {
    if (typeof value === 'boolean') {
      return value ? 'True' : 'False';
    }
    return value === null ? 'None' : JSON.stringify(value);
  }
}
