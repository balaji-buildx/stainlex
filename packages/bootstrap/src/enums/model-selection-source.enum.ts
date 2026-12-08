/**
 * Which `init` rule declared a model, so the config comment can say why it is there (F9 "Explain
 * itself").
 */
export enum ModelSelectionSource {
  /** The `$ref` item schema of the resource's `retrieve` response. */
  retrieveResponse = 'retrieve_response',
  /** The `$ref` item schema of the resource's `create` response, because `retrieve` gave none. */
  createResponse = 'create_response',
  /** A component schema referenced from three or more JSON-pointer locations. */
  repeatedReference = 'repeated_reference',
}
