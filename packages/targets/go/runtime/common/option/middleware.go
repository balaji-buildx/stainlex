// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package option

import (
	"log"
	"net/http"
	"net/http/httputil"
)

// sensitiveLogHeaders are the headers whose values the debug log hides.
var sensitiveLogHeaders = []string{"authorization", "api-key", "x-api-key", "cookie", "set-cookie"}

// WithDebugLog writes each request and response, headers and body, to the
// logger, or to the default logger when logger is nil. The values of
// sensitive headers are hidden.
//
// WithDebugLog is meant for debugging and development, not for production
// code, and its output and signature may change.
func WithDebugLog(logger *log.Logger) RequestOption {
	return WithMiddleware(func(req *http.Request, next MiddlewareNext) (*http.Response, error) {
		if logger == nil {
			logger = log.Default()
		}
		if dump, err := dumpRedactedRequest(req); err == nil {
			logger.Printf("Request Content:\n%s\n", dump)
		}

		res, err := next(req)
		if err != nil {
			return res, err
		}
		if dump, err := dumpRedactedResponse(res); err == nil {
			logger.Printf("Response Content:\n%s\n", dump)
		}
		return res, err
	})
}

// dumpRedactedRequest dumps a request with its sensitive headers hidden. The
// request's own headers are put back by a deferred call, so even a panic while
// dumping leaves the request that is sent unchanged.
func dumpRedactedRequest(req *http.Request) ([]byte, error) {
	headers := req.Header
	req.Header = redactDebugHeaders(headers)
	defer func() { req.Header = headers }()
	return httputil.DumpRequest(req, true)
}

// dumpRedactedResponse dumps a response with its sensitive headers hidden.
func dumpRedactedResponse(res *http.Response) ([]byte, error) {
	headers := res.Header
	res.Header = redactDebugHeaders(headers)
	defer func() { res.Header = headers }()
	return httputil.DumpResponse(res, true)
}

// redactDebugHeaders returns the headers with each value of a sensitive
// header replaced by "***". Headers with none of them are returned unchanged,
// and otherwise a copy is changed, never the original.
func redactDebugHeaders(headers http.Header) http.Header {
	var redacted http.Header
	for _, name := range sensitiveLogHeaders {
		count := len(headers.Values(name))
		if count == 0 {
			continue
		}
		if redacted == nil {
			redacted = headers.Clone()
		}
		redacted.Del(name)
		for i := 0; i < count; i++ {
			redacted.Add(name, "***")
		}
	}
	if redacted == nil {
		return headers
	}
	return redacted
}
