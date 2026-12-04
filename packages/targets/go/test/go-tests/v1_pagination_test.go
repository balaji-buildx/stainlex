package lisco_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.invalid/lisco-go"
	"example.invalid/lisco-go/option"
)

// The v1 auto-pagers walk every page of the three v1 page forms (task 464-P): L's cursor_id page
// sends the last item's id as starting_after until has_more is false; K's next-cursor page sends
// next_cursor as cursor until it is empty; K's nested page sends page_info.after as after.
func TestV1AutoPagingFollowsEachCursor(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path + "?" + r.URL.RawQuery {
		case "/v1/cards?limit=2":
			_, _ = w.Write([]byte(`{"data":[{"id":"c1"},{"id":"c2"}],"has_more":true}`))
		case "/v1/cards?limit=2&starting_after=c2":
			_, _ = w.Write([]byte(`{"data":[{"id":"c3"}],"has_more":false}`))
		case "/v1/channels?":
			_, _ = w.Write([]byte(`{"channels":[{"id":"h1"}],"next_cursor":"n2"}`))
		case "/v1/channels?cursor=n2":
			_, _ = w.Write([]byte(`{"channels":[{"id":"h2"}],"next_cursor":""}`))
		case "/v1/entries?":
			_, _ = w.Write([]byte(`{"entries":[{"id":"e1"}],"page_info":{"after":"a2"}}`))
		case "/v1/entries?after=a2":
			_, _ = w.Write([]byte(`{"entries":[{"id":"e2"}],"page_info":{"after":""}}`))
		default:
			t.Errorf("unexpected request %s", r.URL.String())
		}
	}))
	defer server.Close()
	client := lisco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"))
	ctx := context.Background()

	ids := []string{}
	cards := client.Cards.ListAutoPaging(ctx, lisco.CardListParams{Limit: lisco.Int(2)})
	for cards.Next() {
		ids = append(ids, cards.Current().ID)
	}
	if err := cards.Err(); err != nil || len(ids) != 3 || ids[2] != "c3" || cards.Index() != 3 {
		t.Fatalf("cards %v %v %d", ids, err, cards.Index())
	}

	ids = []string{}
	channels := client.Channels.ListAutoPaging(ctx, lisco.ChannelListParams{})
	for channels.Next() {
		ids = append(ids, channels.Current().ID)
	}
	if err := channels.Err(); err != nil || len(ids) != 2 || ids[1] != "h2" {
		t.Fatalf("channels %v %v", ids, err)
	}

	ids = []string{}
	entries := client.Entries.ListAutoPaging(ctx, lisco.EntryListParams{})
	for entries.Next() {
		ids = append(ids, entries.Current().ID)
	}
	if err := entries.Err(); err != nil || len(ids) != 2 || ids[1] != "e2" {
		t.Fatalf("entries %v %v", ids, err)
	}

	page, err := client.Cards.List(ctx, lisco.CardListParams{Limit: lisco.Int(2)})
	if err != nil || len(page.Data) != 2 || !page.HasMore || page.JSON.RawJSON() == "" {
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
