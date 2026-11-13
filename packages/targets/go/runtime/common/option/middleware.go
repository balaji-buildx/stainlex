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
		logRequest(logger, req)
		res, err := next(req)
		if err == nil {
			logResponse(logger, res)
		}
		return res, err
	})
}

// logRequest logs a request through a shallow copy whose headers are masked.
// Dumping reads the body and leaves a fresh reader in its place, which is
// handed back to the request so it is still sent in full. The request's own
// headers are never touched.
func logRequest(logger *log.Logger, req *http.Request) {
	masked := *req
	masked.Header = maskSensitiveHeaders(req.Header)
	dump, err := httputil.DumpRequest(&masked, true)
	req.Body = masked.Body
	if err == nil {
		logger.Printf("Request Content:\n%s\n", dump)
	}
}

// logResponse logs a response the same way, handing the refreshed body back
// so the caller can still read it.
func logResponse(logger *log.Logger, res *http.Response) {
	masked := *res
	masked.Header = maskSensitiveHeaders(res.Header)
	dump, err := httputil.DumpResponse(&masked, true)
	res.Body = masked.Body
	if err == nil {
		logger.Printf("Response Content:\n%s\n", dump)
	}
}

// maskSensitiveHeaders builds a new header map from the given one in which
// each value of a sensitive header reads "***", one per original value. Keys
// are matched as stored, in their canonical form.
func maskSensitiveHeaders(headers http.Header) http.Header {
	sensitive := make(map[string]bool, len(sensitiveLogHeaders))
	for _, name := range sensitiveLogHeaders {
		sensitive[http.CanonicalHeaderKey(name)] = true
	}
	masked := make(http.Header, len(headers))
	for key, values := range headers {
		if !sensitive[key] {
			masked[key] = values
			continue
		}
		stars := make([]string, len(values))
		for i := range stars {
			stars[i] = "***"
		}
		masked[key] = stars
	}
	return masked
}
