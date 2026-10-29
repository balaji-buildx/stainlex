import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IConfigLocation,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import type { Ajv, ErrorObject, ValidateFunction } from 'ajv';

import { schemaErrorMessages } from '../constants/schema-error-messages.constant.js';
import type { IConfigDocument } from '../interfaces/i-config-document.js';
import type { IStainlessConfig } from '../interfaces/i-stainless-config.js';
import { stainlessConfigSchema } from '../schemas/stainless-config.schema.js';
import type { KeyPathService } from './key-path.service.js';

/** Where a finding goes when neither the key nor any ancestor of it is in the file. */
const documentStart = { line: 1, column: 1 };

/**
 * Ajv adds an `if` error ("must match else schema") beside the error that actually failed inside
 * the branch, so it only restates a finding already reported.
 */
const branchSummaryKeyword = 'if';

/**
 * Validates a loaded config against the bundled schema, before any generation work starts (F2).
 *
 * @remarks
 * Every finding becomes a diagnostic with the YAML line, column and key path, and validation
 * carries on, so the user sees every problem in one pass (F4 "collect, don't stop").
 */
export class ConfigValidationService {
  private readonly validateConfig: ValidateFunction<IStainlessConfig>;

  /**
   * @param ajv - the shared Ajv instance, configured with `allErrors`.
   * @param keyPathService - writes the key path of each violation.
   */
  constructor(
    ajv: Ajv,
    private readonly keyPathService: KeyPathService,
  ) {
    this.validateConfig = ajv.compile(stainlessConfigSchema);
  }

  /**
   * Validates one config document.
   *
   * @param document - the loaded config.
   * @param collector - receives `Config/DuplicateKey` and `Config/SchemaViolation` errors.
   * @returns the typed config, deeply frozen (F2: immutable once validated), or `null` when it
   *   breaks the schema. `null` rather than an exception, because a schema error is a finding to
   *   report alongside the others, not a reason to stop reading the config.
   * @remarks
   * An empty document is validated as an empty mapping, so it yields one finding for the missing
   * `organization` rather than a confusing "must be object" at the root.
   */
  validate(document: IConfigDocument, collector: DiagnosticCollector): IStainlessConfig | null {
    for (const duplicateKey of document.duplicateKeys) {
      collector.add(this.toDuplicateKeyDiagnostic(duplicateKey));
    }
    const data = document.data ?? {};
    if (this.validateConfig(data)) {
      this.freezeDeeply(data);
      return data;
    }
    for (const error of this.validateConfig.errors ?? []) {
      if (error.keyword !== branchSummaryKeyword) {
        collector.add(this.toSchemaViolation(document, data, error));
      }
    }
    return null;
  }

  private toDuplicateKeyDiagnostic(location: IConfigLocation): IDiagnostic {
    return {
      code: 'Config/DuplicateKey',
      severity: DiagnosticSeverity.error,
      message: `${location.keyPath} appears more than once in the same mapping; only the last value is used.`,
      location: { spec: null, config: location },
      target: null,
      fix: `Keep one ${location.keyPath}.`,
    };
  }

  private toSchemaViolation(
    document: IConfigDocument,
    data: unknown,
    error: ErrorObject,
  ): IDiagnostic {
    const tokens = this.toKeyPathTokens(data, error);
    const keyPath = this.keyPathService.format(tokens);
    return {
      code: 'Config/SchemaViolation',
      severity: DiagnosticSeverity.error,
      message: `${keyPath === '' ? 'The config' : keyPath}: ${schemaErrorMessages[error.keyword] ?? error.message ?? 'is not valid'}.`,
      location: { spec: null, config: this.resolveLocation(document, tokens, keyPath) },
      target: null,
      fix: null,
    };
  }

  /**
   * Turns an Ajv error into key-path tokens. A missing required key is addressed by its own path,
   * because that is what the user has to add.
   */
  private toKeyPathTokens(data: unknown, error: ErrorObject): readonly string[] {
    const tokens: string[] = [];
    let current = data;
    for (const segment of error.instancePath.split('/').slice(1)) {
      const name = segment.replaceAll('~1', '/').replaceAll('~0', '~');
      tokens.push(this.keyPathService.toToken(name, Array.isArray(current)));
      current = typeof current === 'object' && current !== null ? Reflect.get(current, name) : null;
    }
    const missingProperty: unknown = error.params.missingProperty;
    return typeof missingProperty === 'string' ? [...tokens, missingProperty] : tokens;
  }

  /**
   * Places a violation at its key or, when the key is missing, at its nearest present ancestor.
   */
  private resolveLocation(
    document: IConfigDocument,
    tokens: readonly string[],
    keyPath: string,
  ): IConfigLocation {
    for (let length = tokens.length; length > 0; length -= 1) {
      const ancestor = document.positions.positionOf(
        this.keyPathService.format(tokens.slice(0, length)),
      );
      if (ancestor !== null) {
        return { ...ancestor, keyPath };
      }
    }
    return { file: document.path, ...documentStart, keyPath };
  }

  private freezeDeeply(value: unknown): void {
    if (typeof value !== 'object' || value === null) {
      return;
    }
    Object.freeze(value);
    for (const child of Object.values(value)) {
      this.freezeDeeply(child);
    }
  }
}
