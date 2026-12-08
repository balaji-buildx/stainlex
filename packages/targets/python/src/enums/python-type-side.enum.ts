/**
 * Which side of the wire a Python type is written for, because the two sides spell the same schema
 * differently (`wiki/03-stainless-reference/python-output-observed-v1.md`, topic 5): a response
 * model is a Pydantic `BaseModel` that reads lists as `List[...]`, a params type is a `TypedDict`
 * that takes `SequenceNotStr[str]` and `Iterable[...]` and names a declared model's `…Param` twin;
 * a method argument is typed as its params field.
 */
export enum PythonTypeSide {
  /** A Pydantic model, as the API returns it (`O types/agency_retrieve_response.py@b90fe1f`). */
  model = 'model',
  /** A `TypedDict`, as the caller sends it (`O types/arrival_and_departure_retrieve_params.py@b90fe1f`). */
  params = 'params',
  /**
   * A method argument, which is typed as its params field is except where noted in
   * `PythonAnnotationService`: a date-time is `Union[str, datetime]` with no `PropertyInfo`
   * (`O resources/arrival_and_departure.py:105@b90fe1f`) and an inline object names its class through
   * the params module (`I resources/rerankings.py:56@12b6674`).
   */
  argument = 'argument',
}
