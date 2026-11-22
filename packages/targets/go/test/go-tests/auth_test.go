package authco_test

import (
	"context"
	"net/http"
	"strings"
	"sync"
	"testing"

	"conformance.invalid/authco-go"
	"conformance.invalid/authco-go/option"
)

func TestEveryCredentialIsSentOnEveryRequest(t *testing.T) {
	var requests []*http.Request
	var mu sync.Mutex
	doer, _ := newTestServer(t, serveRecord(&requests, &mu))
	client := authco.NewClient(doer, option.WithMaxRetries(0),
		option.WithAPIKey("k1"), option.WithBearerToken("t1"), option.WithQueryKey("q1"))
	if _, err := client.Records.Get(context.Background(), "r1"); err != nil {
		t.Fatal(err)
	}
	request := requests[0]
	if got := request.Header.Get("X-Api-Key"); got != "k1" {
		t.Fatalf("api key sent as %q", got)
	}
	if got := request.Header.Get("Authorization"); got != "Bearer t1" {
		t.Fatalf("bearer sent as %q", got)
	}
	if got := request.URL.Query().Get("api_key"); got != "q1" {
		t.Fatalf("query key sent as %q in %s", got, request.URL.RawQuery)
	}
}

func TestUnsetCredentialsSendNothing(t *testing.T) {
	var requests []*http.Request
	var mu sync.Mutex
	doer, _ := newTestServer(t, serveRecord(&requests, &mu))
	client := authco.NewClient(doer, option.WithMaxRetries(0))
	if _, err := client.Records.Get(context.Background(), "r1"); err != nil {
		t.Fatal(err)
	}
	request := requests[0]
	if request.Header.Get("X-Api-Key") != "" || request.Header.Get("Authorization") != "" || request.URL.RawQuery != "" {
		t.Fatalf("credentials sent: %v ?%s", request.Header, request.URL.RawQuery)
	}
}

func TestEmptyQueryKeyIsRefused(t *testing.T) {
	var requests []*http.Request
	var mu sync.Mutex
	doer, _ := newTestServer(t, serveRecord(&requests, &mu))
	client := authco.NewClient(doer, option.WithMaxRetries(0), option.WithQueryKey(""))
	_, err := client.Records.Get(context.Background(), "r1")
	if err == nil || !strings.Contains(err.Error(), "default param cannot be empty string") {
		t.Fatalf("error %v", err)
	}
	if len(requests) != 0 {
		t.Fatalf("a request was sent")
	}
}
