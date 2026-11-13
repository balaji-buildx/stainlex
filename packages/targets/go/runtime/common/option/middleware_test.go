package option

import (
	"bytes"
	"io"
	"log"
	"net/http"
	"strings"
	"testing"
)

func TestLogRequestHidesSensitiveHeadersAndKeepsTheRequest(t *testing.T) {
	var output bytes.Buffer
	req, err := http.NewRequest(http.MethodPost, "http://example.invalid/x", strings.NewReader(`{"a":1}`))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer secret")
	req.Header.Add("Cookie", "one")
	req.Header.Add("Cookie", "two")
	req.Header.Set("X-Visible", "shown")

	logRequest(log.New(&output, "", 0), req)

	logged := output.String()
	if strings.Contains(logged, "secret") || strings.Contains(logged, "one") || strings.Count(logged, "Cookie: ***") != 2 {
		t.Fatalf("log = %q, want sensitive values hidden, one *** per value", logged)
	}
	if !strings.Contains(logged, "X-Visible: shown") || !strings.Contains(logged, `{"a":1}`) {
		t.Fatalf("log = %q, want other headers and the body", logged)
	}
	if req.Header.Get("Authorization") != "Bearer secret" {
		t.Fatal("the request's own Authorization header changed")
	}
	if body, _ := io.ReadAll(req.Body); string(body) != `{"a":1}` {
		t.Fatalf("request body after logging = %q, want it unread", body)
	}
}

func TestLogResponseHidesSetCookieAndKeepsTheBody(t *testing.T) {
	var output bytes.Buffer
	res := &http.Response{
		StatusCode: http.StatusOK,
		ProtoMajor: 1,
		ProtoMinor: 1,
		Header:     http.Header{"Set-Cookie": []string{"session=secret"}},
		Body:       io.NopCloser(strings.NewReader("ok")),
	}

	logResponse(log.New(&output, "", 0), res)

	if logged := output.String(); strings.Contains(logged, "secret") || !strings.Contains(logged, "Set-Cookie: ***") {
		t.Fatalf("log = %q, want Set-Cookie hidden", logged)
	}
	if res.Header.Get("Set-Cookie") != "session=secret" {
		t.Fatal("the response's own Set-Cookie header changed")
	}
	if body, _ := io.ReadAll(res.Body); string(body) != "ok" {
		t.Fatalf("response body after logging = %q, want it unread", body)
	}
}
