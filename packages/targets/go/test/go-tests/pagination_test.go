package pagco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.invalid/pagco-go"
	"example.invalid/pagco-go/option"
)

// The auto-pager walks every page of both page types: the bidirectional Page sends the last ID as
// after_id, then stops when has_more is false; the forward-only PageCursor sends next_page as page.
func TestAutoPagingFollowsTheCursor(t *testing.T) {
	queries := []string{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		queries = append(queries, r.URL.Path+"?"+r.URL.RawQuery)
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path + "?" + r.URL.RawQuery {
		case "/v1/files?limit=2":
			_, _ = w.Write([]byte(`{"data":[{"id":"f1"},{"id":"f2"}],"has_more":true,"first_id":"f1","last_id":"f2"}`))
		case "/v1/files?after_id=f2&limit=2":
			_, _ = w.Write([]byte(`{"data":[{"id":"f3"}],"has_more":false,"first_id":"f3","last_id":"f3"}`))
		case "/v1/skills?":
			_, _ = w.Write([]byte(`{"data":[{"id":"s1"}],"has_more":true,"next_page":"p2"}`))
		case "/v1/skills?page=p2":
			_, _ = w.Write([]byte(`{"data":[{"id":"s2"}],"has_more":true,"next_page":null}`))
		default:
			t.Errorf("unexpected request %s", r.URL.String())
		}
	}))
	defer server.Close()
	client := pagco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"))
	ctx := context.Background()

	ids := []string{}
	pager := client.Files.ListAutoPaging(ctx, pagco.FileListParams{Limit: pagco.Int(2)})
	for pager.Next() {
		ids = append(ids, pager.Current().ID)
	}
	if err := pager.Err(); err != nil || len(ids) != 3 || ids[2] != "f3" || pager.Index() != 3 {
		t.Fatalf("files %v %v %d", ids, err, pager.Index())
	}

	ids = []string{}
	skills := client.Skills.ListAutoPaging(ctx, pagco.SkillListParams{})
	for skills.Next() {
		ids = append(ids, skills.Current().ID)
	}
	if err := skills.Err(); err != nil || len(ids) != 2 || ids[1] != "s2" {
		t.Fatalf("skills %v %v", ids, err)
	}

	page, err := client.Files.List(ctx, pagco.FileListParams{Limit: pagco.Int(2)})
	if err != nil || len(page.Data) != 2 || !page.HasMore {
		t.Fatalf("page %v %v", page, err)
	}
	next, err := page.GetNextPage()
	if err != nil || len(next.Data) != 1 {
		t.Fatalf("next page %v %v", next, err)
	}
	if last, err := next.GetNextPage(); last != nil || err != nil {
		t.Fatalf("a page with has_more false has no next page, got %v %v", last, err)
	}
}
