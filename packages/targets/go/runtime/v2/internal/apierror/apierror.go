// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package apierror

import (
	"fmt"
	"net/http"
	"net/http/httputil"

	"stainlex.invalid/runtime/internal/apijson"
	"stainlex.invalid/runtime/packages/respjson"
)

// Error is an error the API returned: a response with an HTTP status of 400
// or more. The SDK returns every other error as it is, unwrapped.
type Error struct {
	// JSON holds the metadata of the body's fields; check a field's presence
	// with [respjson.Field.Valid].
	JSON struct {
		ExtraFields map[string]respjson.Field
		raw         string
	} `json:"-"`
	StatusCode int
	Request    *http.Request
	Response   *http.Response
}

// RawJSON returns the response body exactly as the API sent it.
func (r Error) RawJSON() string { return r.JSON.raw }

func (r *Error) UnmarshalJSON(data []byte) error {
	return apijson.UnmarshalRoot(data, r)
}

func (r *Error) Error() string {
	status := r.Response.StatusCode
	return fmt.Sprintf("%s %q: %d %s %s", r.Request.Method, r.Request.URL, status, http.StatusText(status), r.JSON.raw)
}

// DumpRequest returns the request as it was sent, with its body when body is
// true.
func (r *Error) DumpRequest(body bool) []byte {
	if r.Request.GetBody != nil {
		r.Request.Body, _ = r.Request.GetBody()
	}
	dump, _ := httputil.DumpRequestOut(r.Request, body)
	return dump
}

// DumpResponse returns the response as it was received, with its body when
// body is true.
func (r *Error) DumpResponse(body bool) []byte {
	dump, _ := httputil.DumpResponse(r.Response, body)
	return dump
}
