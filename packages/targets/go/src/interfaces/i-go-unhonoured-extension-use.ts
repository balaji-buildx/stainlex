/**
 * One use of a spec extension the Go writer does not honour yet, set off its default (M5b task 460):
 * `x-stainless-nominal` or `x-stainless-go-rename-response-model`.
 */
export interface IGoUnhonouredExtensionUse {
  /** What carries it, for example `model Widget: property kind` or `parameter kind`. */
  subject: string;
  /** The extension's name. */
  extension: string;
  /** The JSON pointer of the spec node that carries it, or `null` for a model with none. */
  specPointer: string | null;
}
