package scopeco_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync"
	"testing"

	"example.invalid/scopeco-go"
	"example.invalid/scopeco-go/option"
)

// rewriteTransport sends every request, the token host's included, to one test server.
type rewriteTransport struct{ server *url.URL }

func (t rewriteTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

// scopesServer records each token request's body and each call's credentials.
type scopesServer struct {
	mu          sync.Mutex
	tokenBodies []string
	calls       []*http.Request
}

func newScopesClient(t *testing.T, opts ...option.RequestOption) (scopeco.Client, *scopesServer) {
	recorded := &scopesServer{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		recorded.mu.Lock()
		defer recorded.mu.Unlock()
		if r.URL.Path == "/oauth/token" {
			body, _ := io.ReadAll(r.Body)
			recorded.tokenBodies = append(recorded.tokenBodies, string(body))
			_, _ = w.Write([]byte(`{"access_token":"tok1","expires_in":3600}`))
			return
		}
		recorded.calls = append(recorded.calls, r)
		_, _ = w.Write([]byte(`{"id":"d1"}`))
	}))
	t.Cleanup(server.Close)
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	all := append([]option.RequestOption{option.WithHTTPClient(&http.Client{Transport: rewriteTransport{server: serverURL}}),
		option.WithMaxRetries(0), option.WithClientID("cid"), option.WithClientSecret("csecret")}, opts...)
	return scopeco.NewClient(all...), recorded
}

// [{KeyAuth, OAuth: [admin]}, {OAuth: [write, read, write]}] without a key skips the first
// alternative, so the token asks for the second's scopes, sorted and once each, not admin.
func TestTokenAsksForTheChosenAlternativesScopes(t *testing.T) {
	client, recorded := newScopesClient(t)
	if _, err := client.Docs.Get(context.Background(), "d1"); err != nil {
		t.Fatal(err)
	}
	if len(recorded.tokenBodies) != 1 || recorded.tokenBodies[0] != "grant_type=client_credentials&scope=read+write" {
		t.Fatalf("token bodies %v", recorded.tokenBodies)
	}
	if call := recorded.calls[0]; call.Header.Get("Authorization") != "Bearer tok1" || call.Header.Get("X-Key") != "" {
		t.Fatalf("call headers %v", call.Header)
	}
}

// With the key set, the first alternative is chosen: the key is sent and the token asks for admin.
func TestFirstAlternativeWithBothSchemesSetIsChosen(t *testing.T) {
	client, recorded := newScopesClient(t, option.WithAPIKey("k1"))
	if _, err := client.Docs.Get(context.Background(), "d1"); err != nil {
		t.Fatal(err)
	}
	if len(recorded.tokenBodies) != 1 || recorded.tokenBodies[0] != "grant_type=client_credentials&scope=admin" {
		t.Fatalf("token bodies %v", recorded.tokenBodies)
	}
	if call := recorded.calls[0]; call.Header.Get("Authorization") != "Bearer tok1" || call.Header.Get("X-Key") != "k1" {
		t.Fatalf("call headers %v", call.Header)
	}
}
