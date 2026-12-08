// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package stainlexsdk

import (
	"net/http"
	"time"
)

// defaultResponseHeaderTimeout limits how long the client waits for a
// server's response headers once a request is written. A response body is not
// limited, so a long stream still works, but a server that never answers no
// longer holds a request open forever.
const defaultResponseHeaderTimeout = 10 * time.Minute

// defaultHTTPClient is the [*http.Client] used unless [option.WithHTTPClient]
// gives another. It copies [http.DefaultTransport] and sets the response
// header timeout on the copy, when that transport is the standard library's
// [*http.Transport]. A transport something else has wrapped, such as a tracing
// layer, is kept as it is, with no header timeout.
func defaultHTTPClient() *http.Client {
	transport, ok := http.DefaultTransport.(*http.Transport)
	if !ok {
		return &http.Client{Transport: http.DefaultTransport}
	}
	transport = transport.Clone()
	transport.ResponseHeaderTimeout = defaultResponseHeaderTimeout
	return &http.Client{Transport: transport}
}
