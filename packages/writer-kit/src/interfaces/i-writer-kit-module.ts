import type { OutputFileWriterService } from '../services/output-file-writer.service.js';
import type { TargetWriterRegistryService } from '../services/target-writer-registry.service.js';

/**
 * The services the writer-kit package wires up, handed to the composition root.
 */
export interface IWriterKitModule {
  /** Commits a target's files to its `output_path` all at once, or not at all. */
  outputFileWriterService: OutputFileWriterService;
  /** Resolves a target name to the writer registered for it. */
  targetWriterRegistryService: TargetWriterRegistryService;
}
