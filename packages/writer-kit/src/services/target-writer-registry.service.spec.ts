import { describe, expect, it } from 'vitest';

import { TargetCheckStep } from '../enums/target-check-step.enum.js';
import type { ITargetWriter } from '../ports/target-writer.port.js';
import { TargetWriterRegistryService } from './target-writer-registry.service.js';

const typescriptWriter: ITargetWriter = {
  target: 'typescript',
  checkCommands: [
    { step: TargetCheckStep.lint, command: 'tsc', args: ['--noEmit'] },
    { step: TargetCheckStep.test, command: 'jest', args: [] },
  ],
  write: () => Promise.resolve([]),
};

describe('TargetWriterRegistryService', () => {
  const registry = new TargetWriterRegistryService([typescriptWriter]);

  it("find('typescript') returns the writer; find('kotlin') returns null", () => {
    expect(registry.find('typescript')).toBe(typescriptWriter);
    expect(registry.find('kotlin')).toBeNull();
  });

  it("exposes the registered writer's check commands", () => {
    expect(registry.find('typescript')?.checkCommands).toEqual([
      { step: TargetCheckStep.lint, command: 'tsc', args: ['--noEmit'] },
      { step: TargetCheckStep.test, command: 'jest', args: [] },
    ]);
  });
});
