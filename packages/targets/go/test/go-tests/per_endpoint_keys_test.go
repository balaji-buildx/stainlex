package keyco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"example.invalid/keyco-go"
	"example.invalid/keyco-go/option"
)

// newKeysClient answers every call with a thing, or a list of them, and keeps the requests it saw.
func newKeysClient(t *testing.T, opts ...option.RequestOption) (keyco.Client, *[]*http.Request) {
	requests := []*http.Request{}
	var mu sync.Mutex
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		requests = append(requests, r)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/things" {
			_, _ = w.Write([]byte(`[{"id":"th1"}]`))
			return
		}
		_, _ = w.Write([]byte(`{"id":"th1"}`))
	}))
	t.Cleanup(server.Close)
	all := append([]option.RequestOption{option.WithBaseURL(server.URL), option.WithMaxRetries(0)}, opts...)
	return keyco.NewClient(all...), &requests
}

// A BearerAuth-only operation removes the API key its option set, but keeps the X-Api-Key header
// parameter the method declares, and a query parameter named like the unset query-key scheme.
func TestDeclaredParametersSurviveAnUnselectedScheme(t *testing.T) {
	client, requests := newKeysClient(t, option.WithAPIKey("k1"), option.WithBearerToken("t1"))
	params := keyco.ThingGetParams{XAPIKey: []keyco.KeyKind{"p1"}, APIKey: keyco.String("pq")}
	if _, err := client.Things.Get(context.Background(), "th1", params); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if got := request.Header.Values("X-Api-Key"); len(got) != 1 || got[0] != "p1" {
		t.Fatalf("X-Api-Key sent as %v", got)
	}
	if request.Header.Get("Authorization") != "Bearer t1" || request.URL.Query().Get("api_key") != "pq" {
		t.Fatalf("sent %v ?%s", request.Header, request.URL.RawQuery)
	}
}

// A caller's own X-Api-Key header is sent on an operation that does not select ApiKeyAuth.
func TestCallersHeaderSurvivesAnUnselectedScheme(t *testing.T) {
	client, requests := newKeysClient(t, option.WithAPIKey("k1"), option.WithBearerToken("t1"))
	if _, err := client.Things.Get(context.Background(), "th1", keyco.ThingGetParams{}, option.WithHeader("X-Api-Key", "custom")); err != nil {
		t.Fatal(err)
	}
	if got := (*requests)[0].Header.Values("X-Api-Key"); len(got) != 1 || got[0] != "custom" {
		t.Fatalf("X-Api-Key sent as %v", got)
	}
}

// The root list [{ApiKeyAuth, BearerAuth}, {QueryKey}]: the unset pair is skipped for the query key.
func TestUnsetFirstAlternativeIsSkippedForALaterOne(t *testing.T) {
	client, requests := newKeysClient(t, option.WithQueryKey("q1"))
	if _, err := client.Things.List(context.Background()); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if request.URL.Query().Get("api_key") != "q1" || request.Header.Get("X-Api-Key") != "" || request.Header.Get("Authorization") != "" {
		t.Fatalf("sent %v ?%s", request.Header, request.URL.RawQuery)
	}
}

// An alternative of two schemes sends both, and leaves the query key out.
func TestTwoSchemeAlternativeSendsBoth(t *testing.T) {
	client, requests := newKeysClient(t, option.WithAPIKey("k1"), option.WithBearerToken("t1"), option.WithQueryKey("q1"))
	if _, err := client.Things.List(context.Background()); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if request.Header.Get("X-Api-Key") != "k1" || request.Header.Get("Authorization") != "Bearer t1" || request.URL.Query().Has("api_key") {
		t.Fatalf("sent %v ?%s", request.Header, request.URL.RawQuery)
	}
}

// Half of the pair, and no query key, fails before sending and names every alternative's options.
func TestHalfOfAPairFailsBeforeSending(t *testing.T) {
	client, requests := newKeysClient(t, option.WithAPIKey("k1"))
	_, err := client.Things.List(context.Background())
	if err == nil || !strings.Contains(err.Error(), "set option.WithAPIKey and option.WithBearerToken, or option.WithQueryKey") {
		t.Fatalf("error %v", err)
	}
	if len(*requests) != 0 {
		t.Fatalf("%d requests were sent", len(*requests))
	}
}

// An empty WithAPIKey("") and WithBearerToken("") still write their headers, and an operation that
// selects the query key leaves both out.
func TestEmptyHeaderCredentialsAreLeftOutOfAnUnselectedScheme(t *testing.T) {
	client, requests := newKeysClient(t, option.WithAPIKey(""), option.WithBearerToken(""), option.WithQueryKey("q1"))
	if _, err := client.Things.List(context.Background()); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if len(request.Header.Values("X-Api-Key")) != 0 || len(request.Header.Values("Authorization")) != 0 || request.URL.Query().Get("api_key") != "q1" {
		t.Fatalf("sent %v ?%s", request.Header, request.URL.RawQuery)
	}
}
