package authco_test

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync"
	"testing"

	"conformance.invalid/authco-go/option"
)

// hostTransport sends every request to one test server, and records the host each request named.
type hostTransport struct {
	server *url.URL
	mu     sync.Mutex
	hosts  []string
}

func (t *hostTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	t.mu.Lock()
	t.hosts = append(t.hosts, req.URL.Host)
	t.mu.Unlock()
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

func newTestServer(t *testing.T, handler http.HandlerFunc) (option.RequestOption, *hostTransport) {
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	transport := &hostTransport{server: serverURL}
	return option.WithHTTPClient(&http.Client{Transport: transport}), transport
}

// serveRecord answers every request with a record and keeps the requests it saw.
func serveRecord(requests *[]*http.Request, mu *sync.Mutex) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		*requests = append(*requests, r)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"r1"}`))
	}
}
