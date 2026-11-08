/**
 * A field a README example sets that the request type does not take, because the API marks it
 * read-only in a model used on both sides of the wire.
 */
export interface IReadOnlyExampleField {
  /** The wire names from the params field down to the read-only field. */
  path: readonly string[];
  /** The name of the model that declares the field. */
  modelName: string;
}
