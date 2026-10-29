/**
 * The object form of a `resources.<r>.models.<name>` entry (F7).
 *
 * @remarks
 * Typed only so the reference-or-object union is closed and validates. M0 honours the string form
 * alone: an object-form model's keys are reported as not yet honoured, and the SDK model does not
 * read them.
 */
export interface IModelConfig {
  /** The schema the model binds to. Required by Stainless in this form; not checked in M0. */
  readonly openapi_uri?: string;
}
