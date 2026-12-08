/**
 * One package as `go list -json` prints it (`go help list`), reduced to the fields the Go merge
 * reads. Its keys are Go's own names.
 */
export interface IGoListPackage {
  /** The package's directory, absolute. */
  readonly Dir: string;
  /** Its non-test `.go` files that build for the target platform. */
  readonly GoFiles?: readonly string[];
  /** Its `_test.go` files of the package itself. */
  readonly TestGoFiles?: readonly string[];
  /** Its `_test.go` files of the external `_test` package. */
  readonly XTestGoFiles?: readonly string[];
}
