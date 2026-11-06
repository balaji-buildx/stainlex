import type { DiagnosticCollector } from '@stainlex/diagnostics';
import {
  type IParsedYaml,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';

import { RemoteFetchFailedException } from '../exceptions/remote-fetch-failed.exception.js';
import type { IParsedSpec } from '../interfaces/i-parsed-spec.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Parses a spec file's bytes as YAML or JSON and indexes where each node sits.
 *
 * @remarks
 * YAML and JSON are both read, by content rather than by file extension (F1). Positions come from
 * `@stainlex/source-positions` (ruling R5): this service never tracks YAML positions itself.
 */
export class SpecParserService {
  /**
   * @param yamlSourceService - parses the bytes and finds every node's position.
   * @param specPointerService - writes JSON pointers and indexes positions by them.
   * @param specDiagnosticService - records the findings.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    private readonly specPointerService: SpecPointerService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {}

  /**
   * Parses one spec file.
   *
   * @param file - the file name every location carries, already POSIX.
   * @param rawBytes - the file exactly as read.
   * @param collector - receives a fatal for a syntax error and `OAS/DuplicateKey` for each repeated key.
   * @returns the plain data and the position index.
   * @throws PipelineStoppedException when the text is not a single well-formed YAML or JSON document.
   * @remarks
   * A repeated mapping key is an error and parsing carries on, so a spec that is both duplicated
   * and unusable reports both findings.
   */
  parse(file: string, rawBytes: Uint8Array, collector: DiagnosticCollector): IParsedSpec {
    return this.index(this.parseBytes(file, rawBytes, collector), file, collector);
  }

  /**
   * Parses a fetched remote document, whose text being unusable is a finding at the `$ref` that
   * named it rather than a Fatal (D35).
   *
   * @param url - the document's URL, which every location carries as its file.
   * @param rawBytes - the body as received.
   * @param collector - receives `OAS/DuplicateKey` for each repeated key.
   * @returns the plain data and the position index.
   * @throws RemoteFetchFailedException when the text is not a single well-formed YAML or JSON
   *   document. Nothing is recorded for it here: the bundler records `Schema/ExternalReference`.
   */
  parseFetched(url: string, rawBytes: Uint8Array, collector: DiagnosticCollector): IParsedSpec {
    let parsed: IParsedYaml;
    try {
      parsed = this.yamlSourceService.parse(url, rawBytes);
    } catch (error) {
      if (error instanceof YamlSyntaxException) {
        throw new RemoteFetchFailedException(
          url,
          `the document is not well-formed YAML or JSON: ${error.reason}`,
        );
      }
      throw error;
    }
    return this.index(parsed, url, collector);
  }

  /**
   * Reports the repeated keys and indexes positions and key order of a parsed file.
   */
  private index(parsed: IParsedYaml, file: string, collector: DiagnosticCollector): IParsedSpec {
    this.reportDuplicateKeys(parsed, file, collector);
    return {
      data: parsed.data,
      positions: this.specPointerService.buildIndex(parsed, file),
      keyOrder: this.indexKeyOrder(parsed),
    };
  }

  /**
   * Lists each mapping's keys in source order, by the mapping's pointer. A repeated key is
   * listed once, where it first appears.
   */
  private indexKeyOrder(parsed: IParsedYaml): ReadonlyMap<string, readonly string[]> {
    const keysByPointer = new Map<string, string[]>();
    for (const entry of parsed.entries) {
      const key = entry.segments.at(-1);
      if (entry.isSequenceItem || key === undefined) {
        continue;
      }
      const parentPointer = this.specPointerService.format(entry.segments.slice(0, -1));
      const keys = keysByPointer.get(parentPointer) ?? [];
      if (!keys.includes(key)) {
        keys.push(key);
      }
      keysByPointer.set(parentPointer, keys);
    }
    return keysByPointer;
  }

  /**
   * Parses the bytes, turning the parser's plain syntax error into a fatal diagnostic.
   */
  private parseBytes(
    file: string,
    rawBytes: Uint8Array,
    collector: DiagnosticCollector,
  ): IParsedYaml {
    try {
      return this.yamlSourceService.parse(file, rawBytes);
    } catch (error) {
      if (error instanceof YamlSyntaxException) {
        return this.specDiagnosticService.raiseFatal(
          collector,
          { ...error.position, jsonPointer: '' },
          `The spec is not well-formed YAML or JSON: ${error.reason}.`,
        );
      }
      throw error;
    }
  }

  private reportDuplicateKeys(
    parsed: IParsedYaml,
    file: string,
    collector: DiagnosticCollector,
  ): void {
    for (const duplicateKey of parsed.duplicateKeys) {
      this.specDiagnosticService.reportDuplicateKey(
        collector,
        {
          file,
          line: duplicateKey.position.line,
          column: duplicateKey.position.column,
          jsonPointer: this.specPointerService.format(duplicateKey.segments),
        },
        duplicateKey.segments.at(-1) ?? '',
      );
    }
  }
}
