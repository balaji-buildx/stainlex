import type { ISourcePosition } from '../interfaces/i-source-position.js';

/**
 * Raised when a YAML or JSON file cannot be parsed at all.
 *
 * @remarks
 * Deliberately a plain `Error`, not a `DomainException`: this package depends on nothing but `yaml`
 * (ruling R5), and only the caller knows what the file was and how its failure should surface. Each
 * caller catches this and rethrows its own typed exception or diagnostic (the config package's
 * `ConfigSyntaxException`, the openapi package's fatal spec diagnostic). Left uncaught, it is an
 * internal fault, which is right: a caller that forgot to translate it has a bug.
 */
export class YamlSyntaxException extends Error {
  /**
   * @param position - where the first syntax error starts.
   * @param reason - the parser's one-line description of the error.
   */
  constructor(
    readonly position: ISourcePosition,
    readonly reason: string,
  ) {
    super(`${position.file}:${position.line}:${position.column}: ${reason}`);
    this.name = new.target.name;
  }
}
