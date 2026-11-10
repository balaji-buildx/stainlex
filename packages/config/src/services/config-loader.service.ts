import { existsSync, readFileSync } from 'node:fs';

import type { DiagnosticCollector, IConfigLocation } from '@stainlex/diagnostics';
import {
  type IParsedYaml,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';

import { ConfigFileNotFoundException } from '../exceptions/config-file-not-found.exception.js';
import type { IConfigDocument } from '../interfaces/i-config-document.js';
import type { IKeyPositionIndex } from '../interfaces/i-key-position-index.js';
import type { ConfigDiagnosticService } from './config-diagnostic.service.js';
import type { KeyPathService } from './key-path.service.js';

/**
 * Reads a config file and indexes where each of its keys sits.
 *
 * @remarks
 * Loading never judges the content: validation and the unhonoured-key report do that, with a
 * collector. YAML and JSON are both read, by content rather than by file extension (F2).
 */
export class ConfigLoaderService {
  /**
   * @param yamlSourceService - parses the bytes and finds every node's position.
   * @param keyPathService - writes the key path of each node.
   * @param configDiagnosticService - records a syntax error.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    private readonly keyPathService: KeyPathService,
    private readonly configDiagnosticService: ConfigDiagnosticService,
  ) {}

  /**
   * Loads one config file.
   *
   * @param path - the file, as discovery resolved it. Diagnostics report this exact string.
   * @param collector - the run's collector.
   * @returns the raw bytes, the parsed data, the key-path index and any repeated keys.
   * @throws ConfigFileNotFoundException when the file does not exist or cannot be read.
   * @throws PipelineStoppedException carrying `UserGeneratedFatalError` at the parser's line and
   *   column when the file is not well-formed YAML or JSON.
   */
  load(path: string, collector: DiagnosticCollector): IConfigDocument {
    if (!existsSync(path)) {
      throw new ConfigFileNotFoundException(path);
    }
    return this.loadBytes(path, this.readConfigFile(path), collector);
  }

  /**
   * Indexes config bytes the caller already holds, as `load` does for a file it read.
   *
   * @param path - the name diagnostics report for the bytes; the file is not read.
   * @param rawBytes - the config's bytes.
   * @param collector - the run's collector.
   * @returns the bytes, the parsed data, the key-path index and any repeated keys.
   * @throws PipelineStoppedException carrying `UserGeneratedFatalError` at the parser's line and
   *   column when the bytes are not well-formed YAML or JSON.
   */
  loadBytes(path: string, rawBytes: Uint8Array, collector: DiagnosticCollector): IConfigDocument {
    const parsed = this.parseConfig(path, rawBytes, collector);
    const tokensBySegments = this.buildTokenIndex(parsed);
    return {
      path,
      rawBytes,
      data: parsed.data,
      positions: this.buildPositionIndex(parsed, tokensBySegments),
      duplicateKeys: parsed.duplicateKeys.map((duplicateKey) => {
        const parentTokens = tokensBySegments.get(
          JSON.stringify(duplicateKey.segments.slice(0, -1)),
        );
        const keyPath = this.keyPathService.format([
          ...(parentTokens ?? []),
          duplicateKey.segments.at(-1) ?? '',
        ]);
        return { ...duplicateKey.position, keyPath };
      }),
    };
  }

  /**
   * Reads the file's bytes, turning a file-system refusal (a directory, no permission) into the
   * config's own exception, because the path is the user's input, not a stainlex fault.
   */
  private readConfigFile(path: string): Uint8Array {
    try {
      return readFileSync(path);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      throw new ConfigFileNotFoundException(path, error.message);
    }
  }

  /**
   * Parses the file, turning the parser's plain syntax error into a fatal finding at its position.
   */
  private parseConfig(
    path: string,
    rawBytes: Uint8Array,
    collector: DiagnosticCollector,
  ): IParsedYaml {
    try {
      return this.yamlSourceService.parse(path, rawBytes);
    } catch (error) {
      if (error instanceof YamlSyntaxException) {
        return this.configDiagnosticService.raiseFatal(
          collector,
          { ...error.position, keyPath: '' },
          `The config file is not well-formed YAML or JSON: ${error.reason}.`,
        );
      }
      throw error;
    }
  }

  /**
   * Maps each node's plain segments to its key-path tokens. Entries arrive parent first, so a
   * parent's tokens are always known when its children are reached.
   */
  private buildTokenIndex(parsed: IParsedYaml): ReadonlyMap<string, readonly string[]> {
    const tokensBySegments = new Map<string, readonly string[]>([['[]', []]]);
    for (const entry of parsed.entries) {
      const parentTokens = tokensBySegments.get(JSON.stringify(entry.segments.slice(0, -1))) ?? [];
      const token = this.keyPathService.toToken(entry.segments.at(-1) ?? '', entry.isSequenceItem);
      tokensBySegments.set(JSON.stringify(entry.segments), [...parentTokens, token]);
    }
    return tokensBySegments;
  }

  private buildPositionIndex(
    parsed: IParsedYaml,
    tokensBySegments: ReadonlyMap<string, readonly string[]>,
  ): IKeyPositionIndex {
    const locationsByKeyPath = new Map<string, IConfigLocation>();
    for (const entry of parsed.entries) {
      const keyPath = this.keyPathService.format(
        tokensBySegments.get(JSON.stringify(entry.segments)) ?? [],
      );
      locationsByKeyPath.set(keyPath, { ...entry.position, keyPath });
    }
    const keyPaths = [...locationsByKeyPath.keys()];
    return {
      positionOf: (keyPath) => locationsByKeyPath.get(keyPath) ?? null,
      keyPaths: () => keyPaths,
    };
  }
}
