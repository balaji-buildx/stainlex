package noteco_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.invalid/noteco-go"
	"example.invalid/noteco-go/option"
	"example.invalid/noteco-go/shared"
)

func TestSharedModelIsSentAndDecoded(t *testing.T) {
	body := ""
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		body = string(raw)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"n1","price":{"amount":5,"currency":"eur"}}`))
	}))
	defer server.Close()
	client := noteco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"), option.WithMaxRetries(0))

	price := noteco.MoneyParam{Amount: 7, Currency: noteco.MoneyCurrencyGbp}
	note, err := client.Notes.New(context.Background(), noteco.NoteNewParams{Title: "t", Price: price})
	if err != nil {
		t.Fatal(err)
	}

	if body != `{"title":"t","price":{"amount":7,"currency":"gbp"}}` {
		t.Fatalf("body %s", body)
	}
	var decoded shared.Money = note.Price
	if decoded.Amount != 5 || decoded.Currency != shared.MoneyCurrencyEur {
		t.Fatalf("price %#v", decoded)
	}
	var aliased noteco.Money = decoded
	if aliased.Amount != 5 {
		t.Fatalf("alias %#v", aliased)
	}
}
