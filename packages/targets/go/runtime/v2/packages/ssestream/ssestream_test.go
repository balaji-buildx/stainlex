package ssestream

import (
	"io"
	"net/http"
	"strings"
	"testing"
)

type tick struct {
	N int `json:"n"`
}

func newResponse(body string, contentType string) *http.Response {
	header := http.Header{}
	header.Set("content-type", contentType)
	return &http.Response{Header: header, Body: io.NopCloser(strings.NewReader(body))}
}

func TestDecoderReadsEventsDataAndSkipsComments(t *testing.T) {
	decoder := NewDecoder(newResponse(": keep-alive\nevent: tick\ndata: {\"n\":\ndata:1}\n\ndata: x\n\n", "text/event-stream"))
	if !decoder.Next() {
		t.Fatalf("first event: %v", decoder.Err())
	}
	if got := decoder.Event(); got.Type != "tick" || string(got.Data) != "{\"n\":\n1}\n" {
		t.Fatalf("first event %q %q", got.Type, got.Data)
	}
	if !decoder.Next() || decoder.Event().Type != "" || string(decoder.Event().Data) != "x\n" {
		t.Fatalf("second event %#v", decoder.Event())
	}
	if decoder.Next() || decoder.Err() != nil {
		t.Fatalf("end: %v", decoder.Err())
	}
	if err := decoder.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestNewDecoderReturnsNilWithoutABody(t *testing.T) {
	if NewDecoder(nil) != nil || NewDecoder(&http.Response{}) != nil {
		t.Fatal("a response without a body has no decoder")
	}
}

func TestStreamDecodesEachEventAndStopsOnABadOne(t *testing.T) {
	stream := NewStream[tick](NewDecoder(newResponse("data: {\"n\":1}\n\ndata: {\"n\":2}\n\ndata: oops\n\n", "text/event-stream")), nil)
	var seen []int
	for stream.Next() {
		seen = append(seen, stream.Current().N)
	}
	if len(seen) != 2 || seen[0] != 1 || seen[1] != 2 || stream.Err() == nil {
		t.Fatalf("seen %v err %v", seen, stream.Err())
	}
	if err := stream.Close(); err != nil {
		t.Fatal(err)
	}
}

func TestStreamCarriesTheErrorItWasMadeWith(t *testing.T) {
	failure := io.ErrUnexpectedEOF
	stream := NewStream[tick](nil, failure)
	if stream.Next() || stream.Err() != failure || stream.Close() != nil {
		t.Fatalf("err %v", stream.Err())
	}
}

type fixedDecoder struct{ served bool }

func (d *fixedDecoder) Event() Event { return Event{Type: "fixed", Data: []byte(`{"n":7}`)} }
func (d *fixedDecoder) Next() bool {
	served := d.served
	d.served = true
	return !served
}
func (d *fixedDecoder) Close() error { return nil }
func (d *fixedDecoder) Err() error   { return nil }

func TestRegisterDecoderChoosesByContentType(t *testing.T) {
	RegisterDecoder("Application/X-Fixed", func(io.ReadCloser) Decoder { return &fixedDecoder{} })
	stream := NewStream[tick](NewDecoder(newResponse("", "application/x-fixed")), nil)
	if !stream.Next() || stream.Current().N != 7 || stream.Next() {
		t.Fatalf("registered decoder %v", stream.Err())
	}
}
