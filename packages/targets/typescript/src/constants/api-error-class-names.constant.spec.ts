import { describe, expect, it } from 'vitest';

import * as runtimeErrors from '../../runtime/src/core/error.js';
import { apiErrorClassNames } from './api-error-class-names.constant.js';

describe('apiErrorClassNames', () => {
  it('names exactly the APIError classes the runtime error file exports', () => {
    const exportedApiErrorNames = Object.entries(runtimeErrors)
      .filter(
        ([, value]) =>
          value === runtimeErrors.APIError || value.prototype instanceof runtimeErrors.APIError,
      )
      .map(([name]) => name);

    expect([...apiErrorClassNames].sort()).toEqual(exportedApiErrorNames.sort());
  });

  it('lists each class once', () => {
    expect(new Set(apiErrorClassNames).size).toBe(apiErrorClassNames.length);
  });
});
