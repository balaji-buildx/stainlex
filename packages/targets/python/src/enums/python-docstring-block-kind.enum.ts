/**
 * What one block of a model or params docstring is, which decides how it is laid out
 * (`wiki/03-stainless-reference/python-output-observed-v1-4.md`, the docstring layout).
 */
export enum PythonDocstringBlockKind {
  /** Prose: its whitespace collapsed and, in a field docstring, wrapped (`O types/vehicles_for_agency_list_response.py:63-67@b90fe1f`). */
  paragraph = 'paragraph',
  /** A `- ` list item, wrapped under a two-space hanging indent (`A types/message_create_params.py:216-220@40155da`). */
  listItem = 'listItem',
  /** A fenced code block, kept line for line (`A types/beta/beta_message.py:39-41@40155da`). */
  fence = 'fence',
}
