import type { IWriterKitModule } from './interfaces/i-writer-kit-module.js';
import type { ITargetWriter } from './ports/target-writer.port.js';
import type { IRandom } from './ports/random.port.js';
import { NodeFileSystemService } from './services/node-file-system.service.js';
import { OutputFileWriterService } from './services/output-file-writer.service.js';
import { TargetWriterRegistryService } from './services/target-writer-registry.service.js';

/**
 * Wires the writer-kit package: constructs its services and hands them to the composition root.
 *
 * @param writers - the registered target writers, one per supported target.
 * @param random - the random port, which names the output writer's temporary directory.
 * @returns the writer-kit services. Both are stateless, so one instance serves the whole run.
 * @remarks
 * The file system is constructed here, not injected: only the output writer's own tests need a
 * different one, and they construct the writer directly.
 */
export function createWriterKitModule(
  writers: readonly ITargetWriter[],
  random: IRandom,
): IWriterKitModule {
  return {
    outputFileWriterService: new OutputFileWriterService(new NodeFileSystemService(), random),
    targetWriterRegistryService: new TargetWriterRegistryService(writers),
  };
}
