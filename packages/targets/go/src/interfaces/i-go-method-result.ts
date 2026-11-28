/**
 * How a Go method's body reads for its result: a pointer to a decoded response, a page, a stream, or
 * only an error.
 */
export interface IGoMethodResult {
  /** What the method's Go name adds to its method's: `Streaming` for a stream, else nothing. */
  methodNameSuffix: string;
  /**
   * The lines that declare the raw response first: `var raw *http.Response` for a page
   * (A:messagebatch.go:84@80df704), a `var` block of `raw` and `err` for a stream
   * (A:message.go:82-85@80df704); none otherwise.
   */
  declarationLines: readonly string[];
  /** The named results, for example `(res *Card, err error)` or `(err error)`. */
  signature: string;
  /** What returns an argument error before the request, for example `return nil, err`. */
  errorReturn: string;
  /** The `res` argument `ExecuteNewRequest` decodes into: `&res`, or `nil` with no response. */
  destination: string;
  /** The last line, for example `return res, err`. */
  finalReturn: string;
  /** Lines before the path: a method with no response accepts any media type (H:image.go:59@8dd4897). */
  preludeLines: readonly string[];
  /**
   * Whether the method returns a page, which reads its response through `NewRequestConfig` and
   * `Execute` so the page can fetch the next one (A:messagebatch.go:83-100@80df704).
   */
  isPaged: boolean;
}
