package noteco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"example.invalid/noteco-go"
	"example.invalid/noteco-go/option"
)

type originRecorder struct {
	server  *url.URL
	origins []string
	headers []http.Header
}

func (t *originRecorder) RoundTrip(req *http.Request) (*http.Response, error) {
	t.origins = append(t.origins, req.URL.Scheme+"://"+req.URL.Host)
	t.headers = append(t.headers, req.Header.Clone())
	rewritten := req.Clone(req.Context())
	rewritten.URL.Scheme = t.server.Scheme
	rewritten.URL.Host = t.server.Host
	return http.DefaultTransport.RoundTrip(rewritten)
}

func newRecorder(t *testing.T) (*originRecorder, func()) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"n1"}`))
	}))
	serverURL, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	return &originRecorder{server: serverURL}, server.Close
}

func sendOne(t *testing.T, recorder *originRecorder, opts ...option.RequestOption) {
	all := append([]option.RequestOption{option.WithHTTPClient(&http.Client{Transport: recorder}), option.WithMaxRetries(0)}, opts...)
	client := noteco.NewClient(all...)
	if _, err := client.Notes.Get(context.Background(), "n1"); err != nil {
		t.Fatal(err)
	}
}

func TestClientDefaultsAndEnvironments(t *testing.T) {
	t.Setenv("NOTECO_ZETA_TOKEN", "k_env")
	t.Setenv("NOTECO_CUSTOM_HEADERS", "X-First: 1\nX-Second:  two \nno colon here")
	recorder, closeServer := newRecorder(t)
	defer closeServer()

	sendOne(t, recorder)
	sendOne(t, recorder, option.WithEnvironmentSandbox())
	sendOne(t, recorder, option.WithEnvironmentProduction(), option.WithZetaToken("k_option"))

	wantOrigins := []string{"https://api.notes.invalid", "https://sandbox.notes.invalid", "https://api.notes.invalid"}
	for index, want := range wantOrigins {
		if recorder.origins[index] != want {
			t.Fatalf("request %d went to %s, want %s", index, recorder.origins[index], want)
		}
	}
	if got := recorder.headers[0].Get("Authorization"); got != "Bearer k_env" {
		t.Fatalf("env token sent as %q", got)
	}
	if got := recorder.headers[2].Get("Authorization"); got != "Bearer k_option" {
		t.Fatalf("option token sent as %q", got)
	}
	if recorder.headers[0].Get("X-First") != "1" || recorder.headers[0].Get("X-Second") != "two" {
		t.Fatalf("custom headers %v", recorder.headers[0])
	}
}

func TestClientBaseURLEnvironmentVariableOutranksEnvironmentOption(t *testing.T) {
	t.Setenv("NOTECO_BASE_URL", "https://from-env.notes.invalid/")
	recorder, closeServer := newRecorder(t)
	defer closeServer()

	sendOne(t, recorder, option.WithEnvironmentSandbox())

	if recorder.origins[0] != "https://from-env.notes.invalid" {
		t.Fatalf("request went to %s", recorder.origins[0])
	}
}

func TestClientOptionWithoutCredentialOnlyHoldsItsValue(t *testing.T) {
	recorder, closeServer := newRecorder(t)
	defer closeServer()

	sendOne(t, recorder, option.WithAlphaID("a1"))

	if recorder.headers[0].Get("Authorization") != "" {
		t.Fatalf("an option with no credential sent %v", recorder.headers[0])
	}
}
