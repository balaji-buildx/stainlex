import type { IConfigDocument, IStainlessConfig } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

/**
 * What one classification run reads.
 */
export interface IClassificationRequest {
  /** The loaded config, whose key positions list every key. */
  document: IConfigDocument;
  /** The validated config, which holds the editions. */
  config: IStainlessConfig;
  /** The extension names the spec uses; the caller scans the spec. */
  extensionNames: readonly string[];
  /** Receives a `Config/UnknownEdition` error for each edition the registry does not know. */
  collector: DiagnosticCollector;
}
