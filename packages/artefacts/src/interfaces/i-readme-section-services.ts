import type { ReadmeAdvancedSectionService } from '../services/readme-advanced-section.service.js';
import type { ReadmeSectionService } from '../services/readme-section.service.js';
import type { ReadmeStreamingUploadSectionService } from '../services/readme-streaming-upload-section.service.js';

/**
 * The services that write the README's sections, grouped so `ReadmeFileService`'s constructor stays
 * within the parameter cap.
 */
export interface IReadmeSectionServices {
  /** Writes the core sections: introduction, installation, usage, errors, retries and the rest. */
  core: ReadmeSectionService;
  /** Writes the streaming and file-upload sections. */
  streamingUpload: ReadmeStreamingUploadSectionService;
  /** Writes the advanced-usage sections. */
  advanced: ReadmeAdvancedSectionService;
}
