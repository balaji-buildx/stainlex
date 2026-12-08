package authco_test

import (
	"io"
	"net/http"
	"strconv"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"conformance.invalid/authco-go"
	"conformance.invalid/authco-go/option"
)

// oauthServer is a token endpoint and a records route. Its tokens are tok1, tok2 and so on.
type oauthServer struct {
	tokenCalls  atomic.Int32
	tokenStatus func(call int32) int
	expiresIn   string
	accepted    func(authorization string) bool
	mu          sync.Mutex
	tokenReqs   []*http.Request
	tokenBodies []string
	recordAuths []string
}

func (s *oauthServer) handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	if r.URL.Path == "/oauth/token" {
		s.handleToken(w, r)
		return
	}
	s.mu.Lock()
	s.recordAuths = append(s.recordAuths, r.Header.Get("Authorization"))
	s.mu.Unlock()
	if s.accepted != nil && !s.accepted(r.Header.Get("Authorization")) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":"no"}`))
		return
	}
	_, _ = w.Write([]byte(`{"id":"r1"}`))
}

func (s *oauthServer) handleToken(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	call := s.tokenCalls.Add(1)
	s.mu.Lock()
	s.tokenReqs = append(s.tokenReqs, r)
	s.tokenBodies = append(s.tokenBodies, string(body))
	s.mu.Unlock()
	if status := s.tokenStatus(call); status != http.StatusOK {
		w.WriteHeader(status)
		_, _ = w.Write([]byte(`{"error":"x"}`))
		return
	}
	time.Sleep(50 * time.Millisecond)
	_, _ = w.Write([]byte(`{"access_token":"tok` + strconv.Itoa(int(call)) + `","token_type":"bearer"` + s.expiresIn + `}`))
}

func newOAuth(t *testing.T, expiresIn string, opts ...option.RequestOption) (*authco.Client, *oauthServer, *hostTransport) {
	server := &oauthServer{tokenStatus: func(int32) int { return http.StatusOK }, expiresIn: expiresIn}
	doer, transport := newTestServer(t, server.handle)
	all := append([]option.RequestOption{doer, option.WithMaxRetries(0), option.WithClientID("cid"), option.WithClientSecret("csecret")}, opts...)
	client := authco.NewClient(all...)
	return &client, server, transport
}
