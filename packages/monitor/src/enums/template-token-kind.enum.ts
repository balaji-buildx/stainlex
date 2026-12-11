/** What one piece of a templated text is (appendix A.2). */
export enum TemplateTokenKind {
  /** Text copied as written, including a `\{{` that writes a literal `{{`. */
  literal = 'literal',
  /** `{{name}}`: reads a variable; `{{baseUrl}}` is one. */
  variable = 'variable',
  /** `{{env.NAME}}`: reads the environment core passes in. */
  environment = 'environment',
}
