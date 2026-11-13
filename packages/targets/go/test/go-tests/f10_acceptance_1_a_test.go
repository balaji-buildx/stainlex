package acme_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"conformance.invalid/acme-go"
	"conformance.invalid/acme-go/option"
)

type originTransport struct {
	server  *url.URL
	origins []string
}

func (t *originTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	t.origins = append(t.origins, req.URL.Scheme+"://"+req.URL.Host)
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

func TestF10Acceptance1A(t *testing.T) {
	t.Setenv("ACME_API_KEY", "k_env")
	requests := []*http.Request{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests = append(requests, r)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"c1"}`))
	}))
	defer server.Close()
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	transport := &originTransport{server: serverURL}
	client := acme.NewClient(option.WithHTTPClient(&http.Client{Transport: transport}))
	card, err := client.Cards.Retrieve(context.Background(), "c1")
	if err != nil {
		t.Fatal(err)
	}
	if len(requests) != 1 {
		t.Fatalf("requests %d", len(requests))
	}
	request := requests[0]
	if request.Method != http.MethodGet || request.URL.Path != "/cards/c1" || request.URL.RawQuery != "" {
		t.Fatalf("request %s %s?%s", request.Method, request.URL.Path, request.URL.RawQuery)
	}
	if got := request.Header.Get("Authorization"); got != "Bearer k_env" {
		t.Fatalf("authorization %q", got)
	}
	if len(transport.origins) != 1 || transport.origins[0] != "https://production.conformance.invalid" {
		t.Fatalf("origins %v", transport.origins)
	}
	if card.ID != "c1" || card.JSON.RawJSON() != `{"id":"c1"}` {
		t.Fatalf("card %#v", card)
	}
}
