package widgetco_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.invalid/widgetco-go"
	"example.invalid/widgetco-go/option"
)

func TestServices(t *testing.T) {
	bodies := map[string]string{}
	accepts := map[string]string{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		key := r.Method + " " + r.URL.Path
		bodies[key] = string(body)
		accepts[key] = r.Header.Get("Accept")
		w.Header().Set("Content-Type", "application/json")
		switch key {
		case "GET /widgets":
			_, _ = w.Write([]byte(`[{"id":"w1","created_by":"u"}]`))
		case "POST /widgets":
			_, _ = w.Write([]byte(`{"id":"w2"}`))
		default:
			w.WriteHeader(http.StatusNoContent)
		}
	}))
	defer server.Close()
	client := widgetco.NewClient(option.WithBaseURL(server.URL), option.WithAPIKey("k"))
	ctx := context.Background()
	widgets, err := client.Widgets.List(ctx)
	if err != nil || len(*widgets) != 1 || (*widgets)[0].ID != "w1" || (*widgets)[0].CreatedBy != "u" {
		t.Fatalf("list %v %v", widgets, err)
	}
	created, err := client.Widgets.New(ctx, widgetco.WidgetNewParams{
		Name: widgetco.F("n"),
		Spec: widgetco.F(widgetco.WidgetSpecParam{Label: widgetco.F("l"), Passcode: widgetco.F("p")}),
	})
	if err != nil || created.ID != "w2" {
		t.Fatalf("create %v %v", created, err)
	}
	if got := bodies["POST /widgets"]; got != `{"name":"n","spec":{"label":"l","passcode":"p"}}` {
		t.Fatalf("create body %s", got)
	}
	if err := client.Widgets.Delete(ctx, "w1"); err != nil {
		t.Fatal(err)
	}
	if got := accepts["DELETE /widgets/w1"]; got != "*/*" {
		t.Fatalf("delete accept %q", got)
	}
	if err := client.Widgets.Delete(ctx, ""); err == nil || err.Error() != "missing required widget_id parameter" {
		t.Fatalf("empty argument %v", err)
	}
}
