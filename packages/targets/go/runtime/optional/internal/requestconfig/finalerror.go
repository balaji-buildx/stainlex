// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package requestconfig

// FinalError ends a call at once. A middleware returns it for a failure that
// must not be retried, such as a token request that has had retries of its own,
// and the call returns the error it wraps, unchanged.
type FinalError struct {
	Err error
}

func (e *FinalError) Error() string { return e.Err.Error() }

func (e *FinalError) Unwrap() error { return e.Err }
