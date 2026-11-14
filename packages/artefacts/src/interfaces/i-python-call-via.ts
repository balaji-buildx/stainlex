/** How a README call reaches its method other than directly (`PythonReadmeSnippetService.renderCallVia`). */
export interface IPythonCallVia {
  /** The options of `with_options(...)`, such as `max_retries=5`. */
  options?: string;
  /** The accessor set before the method, such as `with_raw_response`. */
  accessor?: string;
}
