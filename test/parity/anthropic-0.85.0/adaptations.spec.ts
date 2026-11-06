import { describe, expect, it } from 'vitest';

import { adaptations } from './adaptations.js';

describe('the parity adaptations of anthropic-0.85.0', () => {
  it('the parity adaptations list is empty', () => {
    expect(adaptations).toEqual([]);
  });
});
