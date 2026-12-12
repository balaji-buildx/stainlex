/**
 * A CommonJS module whose `exports.default` holds its one export, as TypeScript types a default import of it under
 * `NodeNext` resolution (Ajv's `dist/standalone` and `dist/runtime/*` modules).
 */
export interface ICommonJsModule<TExport> {
  /** The module's `exports.default`. */
  readonly default: TExport;
}
