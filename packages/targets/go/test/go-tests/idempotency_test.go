package acme_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"sync"
	"testing"

	"conformance.invalid/acme-go"
	"conformance.invalid/acme-go/option"
)

type rewriteTransport struct {
	server *url.URL
}

func (t *rewriteTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

// serveCards answers a POST with 503 twice, then 200, and keeps each request's idempotency key.
func serveCards(t *testing.T) (*http.Client, *[]string, *[]string) {
	var mu sync.Mutex
	var postKeys, getKeys []string
	posts := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if r.Method == http.MethodGet {
			getKeys = append(getKeys, r.Header.Get("Idempotency-Key"))
		} else {
			postKeys = append(postKeys, r.Header.Get("Idempotency-Key"))
			posts++
			if posts < 3 {
				w.WriteHeader(http.StatusServiceUnavailable)
				return
			}
		}
		_, _ = w.Write([]byte(`{"id":"c1"}`))
	}))
	t.Cleanup(server.Close)
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	return &http.Client{Transport: &rewriteTransport{server: serverURL}}, &postKeys, &getKeys
}

func TestIdempotencyKeyIsOneForTheCallAndKeptByRetries(t *testing.T) {
	httpClient, postKeys, getKeys := serveCards(t)
	client := acme.NewClient(option.WithHTTPClient(httpClient))
	if _, err := client.Cards.New(context.Background(), acme.CardNewParams{Name: "n"}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Cards.Get(context.Background(), "c1"); err != nil {
		t.Fatal(err)
	}
	pattern := regexp.MustCompile(`^stainless-go-retry-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
	if len(*postKeys) != 3 || !pattern.MatchString((*postKeys)[0]) || (*postKeys)[1] != (*postKeys)[0] || (*postKeys)[2] != (*postKeys)[0] {
		t.Fatalf("post keys %v", *postKeys)
	}
	if len(*getKeys) != 1 || (*getKeys)[0] != "" {
		t.Fatalf("get keys %v", *getKeys)
	}
}

func TestEachCallMakesItsOwnKey(t *testing.T) {
	httpClient, postKeys, _ := serveCards(t)
	client := acme.NewClient(option.WithHTTPClient(httpClient), option.WithMaxRetries(0))
	_, _ = client.Cards.New(context.Background(), acme.CardNewParams{Name: "n"})
	_, _ = client.Cards.New(context.Background(), acme.CardNewParams{Name: "n"})
	if len(*postKeys) != 2 || (*postKeys)[0] == (*postKeys)[1] {
		t.Fatalf("post keys %v", *postKeys)
	}
}

func TestCallerKeyIsNeverReplaced(t *testing.T) {
	httpClient, postKeys, _ := serveCards(t)
	client := acme.NewClient(option.WithHTTPClient(httpClient))
	if _, err := client.Cards.New(context.Background(), acme.CardNewParams{Name: "n"}, option.WithHeader("Idempotency-Key", "mine")); err != nil {
		t.Fatal(err)
	}
	for _, key := range *postKeys {
		if key != "mine" {
			t.Fatalf("post keys %v", *postKeys)
		}
	}
}
