package basicco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"

	"conformance.invalid/basicco-go"
	"conformance.invalid/basicco-go/option"
)

type rewriteTransport struct{ server *url.URL }

func (t *rewriteTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

func authorizationOf(t *testing.T, opts ...option.RequestOption) string {
	got := "unset"
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.Header.Get("Authorization")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"n1"}`))
	}))
	defer server.Close()
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	all := append([]option.RequestOption{option.WithHTTPClient(&http.Client{Transport: &rewriteTransport{server: serverURL}}), option.WithMaxRetries(0)}, opts...)
	client := basicco.NewClient(all...)
	if _, err := client.Notes.Get(context.Background(), "n1"); err != nil {
		t.Fatal(err)
	}
	return got
}

func TestBasicCredentialsAreSentOnceBothAreSet(t *testing.T) {
	want := os.Getenv("EXPECTED_AUTHORIZATION")
	if got := authorizationOf(t, option.WithUsername("user"), option.WithPassword("pass")); got != want {
		t.Fatalf("username then password: %q, want %q", got, want)
	}
	if got := authorizationOf(t, option.WithPassword("pass"), option.WithUsername("user")); got != want {
		t.Fatalf("password then username: %q, want %q", got, want)
	}
	if got := authorizationOf(t, option.WithUsername("user")); got != "" {
		t.Fatalf("username alone: %q", got)
	}
}

func TestBasicEmptyPasswordIsAValue(t *testing.T) {
	want := os.Getenv("EXPECTED_EMPTY_PASSWORD_AUTHORIZATION")
	if got := authorizationOf(t, option.WithUsername("user"), option.WithPassword("")); got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}
