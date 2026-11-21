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
	body     string
}

func TestNotesServices(t *testing.T) {
	var mutex sync.Mutex
	sent := []sentRequest{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		mutex.Lock()
		sent = append(sent, sentRequest{r.Method, r.URL.Path, r.URL.RawQuery, string(body)})
		mutex.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"n1"}`))
	}))
	defer server.Close()
	client := noteco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"), option.WithMaxRetries(0))
	ctx := context.Background()

	if _, err := client.Notes.New(ctx, noteco.NoteNewParams{Title: "t", Labels: []string{"red"}}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Search(ctx, noteco.NoteSearchParams{Limit: param.NewOpt[int64](2)}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Get(ctx, "n1"); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Delete(ctx, "n1"); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Upload(ctx, noteco.NoteUploadParams{File: strings.NewReader("x")}); err != nil {
		t.Fatal(err)
	}
	if _, err := client.Notes.Get(ctx, ""); err == nil || err.Error() != "missing required note_id parameter" {
		t.Fatalf("missing path argument: %v", err)
	}

	mutex.Lock()
	defer mutex.Unlock()
	if len(sent) != 5 {
		t.Fatalf("requests %d", len(sent))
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
	if !slices.Equal(names, []string{"labels", "title"}) {
		t.Fatalf("JSON body %s", sent[0].body)
	}
	if sent[1].method != http.MethodGet || sent[1].rawQuery != "limit=2" || sent[1].body != "" {
		t.Fatalf("query and header %+v", sent[1])
	}
	for _, request := range sent[2:4] {
		if request.path != "/notes/n1" || request.rawQuery != "" || request.body != "" {
			t.Fatalf("a path-only method sends no body or query %+v", request)
		}
	}
	if sent[2].method != http.MethodGet || sent[3].method != http.MethodDelete {
		t.Fatalf("verbs %s %s", sent[2].method, sent[3].method)
	}
	if !strings.Contains(sent[4].body, `name="file"`) {
		t.Fatalf("multipart body %s", sent[4].body)
	}
}
