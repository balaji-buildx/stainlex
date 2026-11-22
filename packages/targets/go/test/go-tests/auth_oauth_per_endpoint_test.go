package authco_test

import (
	"context"
	"net/http"
	"strings"
	"testing"

	"conformance.invalid/authco-go"
	"conformance.invalid/authco-go/option"
)

// An operation that lists only OAuth sends its token and no API key; the token request asks for
// the operation's scope and carries no API key either (f11-acceptance-2-b).
func TestOAuthOperationSendsOnlyTheToken(t *testing.T) {
	client, server, _ := newOAuth(t, `,"expires_in":3600`, option.WithAPIKey("k1"))
	if _, err := client.Records.Get(context.Background(), "r1"); err != nil {
		t.Fatal(err)
	}
	token := server.tokenReqs[0]
	if token.Header.Get("X-Api-Key") != "" || server.tokenBodies[0] != "grant_type=client_credentials&scope=read" {
		t.Fatalf("token request %v %q", token.Header, server.tokenBodies[0])
	}
	if len(server.recordAuths) != 1 || server.recordAuths[0] != "Bearer tok1" {
		t.Fatalf("authorizations %v", server.recordAuths)
	}
}

// Without the client credentials, the OAuth operation fails before any request, naming both options.
func TestOAuthOperationWithoutClientCredentialsFailsBeforeSending(t *testing.T) {
	server := &oauthServer{tokenStatus: func(int32) int { return http.StatusOK }}
	doer, _ := newTestServer(t, server.handle)
	client := authco.NewClient(doer, option.WithMaxRetries(0), option.WithAPIKey("k1"), option.WithClientID("cid"))
	_, err := client.Records.Get(context.Background(), "r1")
	if err == nil || !strings.Contains(err.Error(), "option.WithClientID and option.WithClientSecret") {
		t.Fatalf("error %v", err)
	}
	if server.tokenCalls.Load() != 0 || len(server.recordAuths) != 0 {
		t.Fatalf("a request was sent")
	}
}
