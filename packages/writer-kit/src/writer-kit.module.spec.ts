import { describe, expect, it } from 'vitest';

import { OutputFileWriterService } from './services/output-file-writer.service.js';
import { TargetWriterRegistryService } from './services/target-writer-registry.service.js';
import { createWriterKitModule } from './writer-kit.module.js';

describe('createWriterKitModule', () => {
  it('constructs the output file writer and the registry', () => {
    const module = createWriterKitModule([], { nextFloat: () => 0 });

    expect(module.outputFileWriterService).toBeInstanceOf(OutputFileWriterService);
    expect(module.targetWriterRegistryService).toBeInstanceOf(TargetWriterRegistryService);
  });
});
