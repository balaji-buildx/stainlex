package itemco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync/atomic"
	"testing"

	"example.invalid/itemco-go"
	"example.invalid/itemco-go/internal/apierror"
	"example.invalid/itemco-go/option"
)

// rewriteTransport sends every request, the token host's included, to one test server.
type rewriteTransport struct{ server *url.URL }

func (t rewriteTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

// A token request that fails on a later page ends the auto-pager with the token endpoint's error,
// unwrapped, and the page request is not retried around it (review N1): the token is stale on
// arrival, so each page fetches one, and the second is refused with a 400.
func TestTokenFailureOnALaterPageIsNotRetried(t *testing.T) {
	var tokenCalls, pageCalls atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/oauth/token" {
			if tokenCalls.Add(1) > 1 {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = w.Write([]byte(`{"error":"invalid_client"}`))
				return
			}
			_, _ = w.Write([]byte(`{"access_token":"tok1","expires_in":1}`))
			return
		}
		pageCalls.Add(1)
		_, _ = w.Write([]byte(`{"data":[{"id":"i1"}],"has_more":true,"next_page":"p2"}`))
	}))
	defer server.Close()
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	client := itemco.NewClient(option.WithHTTPClient(&http.Client{Transport: rewriteTransport{server: serverURL}}),
		option.WithMaxRetries(2), option.WithClientID("cid"), option.WithClientSecret("csecret"))

	pager := client.Items.ListAutoPaging(context.Background(), itemco.ItemListParams{})
	ids := []string{}
	for pager.Next() {
		ids = append(ids, pager.Current().ID)
	}
	apiErr, isBare := pager.Err().(*apierror.Error)
	if !isBare || apiErr.StatusCode != http.StatusBadRequest {
		t.Fatalf("error %T %v", pager.Err(), pager.Err())
	}
	if len(ids) != 1 || tokenCalls.Load() != 2 || pageCalls.Load() != 1 {
		t.Fatalf("items %v, %d token requests, %d page requests", ids, tokenCalls.Load(), pageCalls.Load())
	}
}
