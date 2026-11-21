package noteco_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"sort"
	"strings"
	"sync"
	"testing"

	"example.invalid/noteco-go"
	"example.invalid/noteco-go/option"
	"example.invalid/noteco-go/packages/param"
)

type sentRequest struct {
	method   string
	path     string
	rawQuery string
	features []string
	body     string
}

func TestHeaderParams(t *testing.T) {
	var mutex sync.Mutex
	sent := []sentRequest{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mutex.Lock()
		sent = append(sent, sentRequest{r.Method, r.URL.Path, r.URL.RawQuery, r.Header.Values("x-feature"), string(body)})
		mutex.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"n1","feature":"alpha"}`))
	}))
	defer server.Close()
	client := noteco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"), option.WithMaxRetries(0))
	ctx := context.Background()
	features := []noteco.Feature{noteco.FeatureAlpha, noteco.FeatureBeta, "gamma"}

	created, err := client.Notes.New(ctx, noteco.NoteNewParams{Title: "t", Feature: noteco.FeatureBeta, Labels: []string{"red"}, XFeature: features})
	if err != nil {
		t.Fatal(err)
	}
	if created.Feature != noteco.FeatureAlpha {
		t.Fatalf("response field of an open enum: %q", created.Feature)
	}
	if _, err := client.Notes.Search(ctx, noteco.NoteSearchParams{Limit: param.NewOpt[int64](2), XFeature: features}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Get(ctx, "n1", noteco.NoteGetParams{XFeature: features}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Delete(ctx, "n1", noteco.NoteDeleteParams{XFeature: features}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Archive(ctx, "n1", noteco.NoteArchiveParams{XFeature: features}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Upload(ctx, noteco.NoteUploadParams{File: strings.NewReader("x"), XFeature: features}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Get(ctx, "n1", noteco.NoteGetParams{}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Archive(ctx, "n1", noteco.NoteArchiveParams{XFeature: []noteco.Feature{}}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Get(ctx, "", noteco.NoteGetParams{}); err == nil || err.Error() != "missing required note_id parameter" {
		t.Fatalf("missing path argument: %v", err)
	}

	mutex.Lock()
	defer mutex.Unlock()
	if len(sent) != 8 {
		t.Fatalf("requests %d", len(sent))
	}
	for _, request := range sent[:6] {
		if !slices.Equal(request.features, []string{"alpha", "beta", "gamma"}) {
			t.Fatalf("%s %s: one x-feature header per item: %v", request.method, request.path, request.features)
		}
		if strings.Contains(request.rawQuery, "feature") {
			t.Fatalf("%s %s: the header leaks into the query: %s", request.method, request.path, request.rawQuery)
		}
	}
	for _, request := range sent[6:] {
		if len(request.features) != 0 {
			t.Fatalf("%s %s: an unset or empty list sends no header: %v", request.method, request.path, request.features)
		}
	}
	keys := map[string]any{}
	if err := json.Unmarshal([]byte(sent[0].body), &keys); err != nil {
		t.Fatal(err)
	}
	names := []string{}
	for name := range keys {
		names = append(names, name)
	}
	sort.Strings(names)
	if !slices.Equal(names, []string{"feature", "labels", "title"}) {
		t.Fatalf("JSON body %s", sent[0].body)
	}
	if !strings.Contains(sent[0].body, `"feature":"beta"`) {
		t.Fatalf("open enum field %s", sent[0].body)
	}
	if sent[1].method != http.MethodGet || sent[1].rawQuery != "limit=2" || sent[1].body != "" {
		t.Fatalf("query and header %+v", sent[1])
	}
	for _, request := range []sentRequest{sent[2], sent[3], sent[4], sent[6], sent[7]} {
		if request.rawQuery != "" || request.body != "" {
			t.Fatalf("header only sends no body or query %+v", request)
		}
	}
	if sent[2].method != http.MethodGet || sent[3].method != http.MethodDelete || sent[4].method != http.MethodPost {
		t.Fatalf("verbs %s %s %s", sent[2].method, sent[3].method, sent[4].method)
	}
	if sent[2].path != "/notes/n1" || sent[3].path != "/notes/n1" || sent[4].path != "/notes/n1/archive" || sent[7].method != http.MethodPost {
		t.Fatalf("header-only POST %+v %+v", sent[4], sent[7])
	}
	if !strings.Contains(sent[5].body, `name="file"`) || strings.Contains(sent[5].body, "feature") {
		t.Fatalf("multipart body %s", sent[5].body)
	}
}
