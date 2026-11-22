package authco_test

import (
	"context"
	"net/http"
	"sync"
	"testing"

	"conformance.invalid/authco-go"
	"conformance.invalid/authco-go/option"
)

func TestSchemeKeywordReplacesBearer(t *testing.T) {
	var requests []*http.Request
	var mu sync.Mutex
	doer, _ := newTestServer(t, serveRecord(&requests, &mu))
	client := authco.NewClient(doer, option.WithMaxRetries(0),
		option.WithAPIKey("k1"), option.WithBearerToken("abc"))
	if _, err := client.Records.Get(context.Background(), "r1"); err != nil {
		t.Fatal(err)
	}
	if got := requests[0].Header.Get("Authorization"); got != "Token abc" {
		t.Fatalf("authorization %q", got)
	}
	if got := requests[0].Header.Get("X-Api-Key"); got != "k1" {
		t.Fatalf("api key %q", got)
	}
}
