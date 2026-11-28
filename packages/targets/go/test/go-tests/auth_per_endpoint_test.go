package authco_test

import (
	"context"
	"net/http"
	"strings"
	"sync"
	"testing"

	"conformance.invalid/authco-go"
	"conformance.invalid/authco-go/internal/apierror"
	"conformance.invalid/authco-go/option"
)

// serveRecords answers a list as a list and a retrieve as one record, and keeps the requests it saw.
func serveRecords(requests *[]*http.Request, mu *sync.Mutex) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		*requests = append(*requests, r)
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/records" || r.URL.Path == "/records/search" {
			_, _ = w.Write([]byte(`[{"id":"r1"}]`))
			return
		}
		_, _ = w.Write([]byte(`{"id":"r1"}`))
	}
}

func newPerEndpointClient(t *testing.T, opts ...option.RequestOption) (authco.Client, *[]*http.Request) {
	requests := []*http.Request{}
	var mu sync.Mutex
	doer, _ := newTestServer(t, serveRecords(&requests, &mu))
	return authco.NewClient(append([]option.RequestOption{doer, option.WithMaxRetries(0)}, opts...)...), &requests
}

func everyCredential() []option.RequestOption {
	return []option.RequestOption{option.WithAPIKey("k1"), option.WithBearerToken("t1"), option.WithQueryKey("q1")}
}

// A BearerAuth-only operation sends the bearer token and leaves the other credentials out.
func TestOnlyTheOperationsSchemeIsSent(t *testing.T) {
	client, requests := newPerEndpointClient(t, everyCredential()...)
	if _, err := client.Records.Get(context.Background(), "r1"); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if request.Header.Get("Authorization") != "Bearer t1" || request.Header.Get("X-Api-Key") != "" || request.URL.Query().Has("api_key") {
		t.Fatalf("credentials sent: %v ?%s", request.Header, request.URL.RawQuery)
	}
}

// A QueryKey-only operation sends the query pair and no header credential.
func TestQueryKeyOperationSendsOnlyTheQueryKey(t *testing.T) {
	client, requests := newPerEndpointClient(t, everyCredential()...)
	if _, err := client.Records.Search(context.Background()); err != nil {
		t.Fatal(err)
	}
	request := (*requests)[0]
	if request.URL.Query().Get("api_key") != "q1" || request.Header.Get("X-Api-Key") != "" || request.Header.Get("Authorization") != "" {
		t.Fatalf("credentials sent: %v ?%s", request.Header, request.URL.RawQuery)
	}
}

// [{}, {ApiKeyAuth: []}] takes {}, the first alternative, with or without a key.
func TestEmptyAlternativeListedFirstSendsNothing(t *testing.T) {
	for _, opts := range [][]option.RequestOption{nil, {option.WithAPIKey("k1")}} {
		client, requests := newPerEndpointClient(t, opts...)
		if _, err := client.Records.List(context.Background()); err != nil {
			t.Fatal(err)
		}
		request := (*requests)[0]
		if request.Header.Get("X-Api-Key") != "" || request.Header.Get("Authorization") != "" || request.URL.RawQuery != "" {
			t.Fatalf("credentials sent: %v ?%s", request.Header, request.URL.RawQuery)
		}
	}
}

// With no alternative set, the call fails before any request, naming the option that would satisfy
// it; a per-call option is applied before the selection, so it satisfies the operation.
func TestUnsatisfiableOperationFailsBeforeSending(t *testing.T) {
	client, requests := newPerEndpointClient(t, option.WithAPIKey("k1"))
	_, err := client.Records.Get(context.Background(), "r1")
	if _, isStatus := err.(*apierror.Error); err == nil || isStatus || !strings.Contains(err.Error(), "option.WithBearerToken") {
		t.Fatalf("error %T %v", err, err)
	}
	if len(*requests) != 0 {
		t.Fatalf("%d requests were sent", len(*requests))
	}
	if _, err := client.Records.Get(context.Background(), "r1", option.WithBearerToken("late")); err != nil {
		t.Fatal(err)
	}
	if got := (*requests)[0].Header.Get("Authorization"); got != "Bearer late" || (*requests)[0].Header.Get("X-Api-Key") != "" {
		t.Fatalf("credentials sent: %v", (*requests)[0].Header)
	}
}
