// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package ssestream

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
)

// Decoder reads a streamed response body one event at a time.
type Decoder interface {
	Event() Event
	Next() bool
	Close() error
	Err() error
}

// NewDecoder picks the decoder registered for the response's content type,
// or the text/event-stream decoder when none is. A response without a body
// has no decoder.
func NewDecoder(res *http.Response) Decoder {
	if res == nil || res.Body == nil {
		return nil
	}
	if newDecoder, registered := decoderTypes[res.Header.Get("content-type")]; registered {
		return newDecoder(res.Body)
	}
	scanner := bufio.NewScanner(res.Body)
	scanner.Buffer(nil, bufio.MaxScanTokenSize<<9)
	return &eventStreamDecoder{rc: res.Body, scn: scanner}
}

var decoderTypes = map[string](func(io.ReadCloser) Decoder){}

// RegisterDecoder makes NewDecoder use decoder for responses of a content
// type.
func RegisterDecoder(contentType string, decoder func(io.ReadCloser) Decoder) {
	decoderTypes[strings.ToLower(contentType)] = decoder
}

// Event is one event of a stream: its type, from the "event" field, and its
// data, each "data" line followed by a newline.
type Event struct {
	Type string
	Data []byte
}

// eventStreamDecoder decodes text/event-stream: a blank line ends an event, a
// line starting with a colon is a comment, and fields other than "event" and
// "data" are ignored.
type eventStreamDecoder struct {
	evt Event
	rc  io.ReadCloser
	scn *bufio.Scanner
	err error
}

func (s *eventStreamDecoder) Next() bool {
	if s.err != nil {
		return false
	}
	var eventType string
	var data bytes.Buffer
	for s.scn.Scan() {
		line := s.scn.Bytes()
		if len(line) == 0 {
			s.evt = Event{Type: eventType, Data: data.Bytes()}
			return true
		}
		field, value, _ := bytes.Cut(line, []byte(":"))
		value = bytes.TrimPrefix(value, []byte(" "))
		switch string(field) {
		case "event":
			eventType = string(value)
		case "data":
			data.Write(value)
			data.WriteByte('\n')
		}
	}
	s.err = s.scn.Err()
	return false
}

func (s *eventStreamDecoder) Event() Event { return s.evt }

func (s *eventStreamDecoder) Close() error { return s.rc.Close() }

func (s *eventStreamDecoder) Err() error { return s.err }

// Stream decodes the events of a streamed response into a T, as the SDK's
// event handlers say.
type Stream[T any] struct {
	decoder Decoder
	cur     T
	err     error
	done    bool
}

// NewStream wraps a decoder, or the error that stopped the request.
func NewStream[T any](decoder Decoder, err error) *Stream[T] {
	return &Stream[T]{decoder: decoder, err: err}
}

// Next moves to the next value, and reports false at the end of the stream
// or on an error. Read the value with Stream.Current and the error with
// Stream.Err:
//
//	for stream.Next() {
//		value := stream.Current()
//	}
//	if err := stream.Err(); err != nil {
//		// ...
//	}
func (s *Stream[T]) Next() bool {
	if s.err != nil || s.done {
		return false
	}
	for s.decoder.Next() {
		// An event with no data is not dispatched.
		if len(s.decoder.Event().Data) == 0 {
			continue
		}
		// stainlex:slot sse-event-handlers
	}
	s.err = s.decoder.Err()
	return false
}

// drain reads the rest of the stream and drops it, so the connection is read
// to its end.
func (s *Stream[T]) drain() bool {
	for s.decoder.Next() {
	}
	s.done = true
	s.err = s.decoder.Err()
	return false
}

// stop ends the stream and closes the connection without reading the rest.
func (s *Stream[T]) stop() bool {
	s.done = true
	s.err = s.decoder.Close()
	return false
}

// eventError is the error an event stands for: its data, or the value of
// errorProperty in it when the data has that property.
func eventError(data []byte, errorProperty string) error {
	var fields map[string]json.RawMessage
	if errorProperty != "" && json.Unmarshal(data, &fields) == nil {
		if value, ok := fields[errorProperty]; ok {
			data = value
		}
	}
	return fmt.Errorf("received error while streaming: %s", string(data))
}

// propertyError is the error an event's data carries in errorProperty when
// that property is present and truthy, else nil.
func propertyError(data []byte, errorProperty string) error {
	var fields map[string]any
	if json.Unmarshal(data, &fields) != nil || !isTruthy(fields[errorProperty]) {
		return nil
	}
	return eventError(data, errorProperty)
}

// isTruthy reports whether a JSON value is true, a number other than zero, or
// a string, array or object that is not empty.
func isTruthy(value any) bool {
	switch typed := value.(type) {
	case nil:
		return false
	case bool:
		return typed
	case float64:
		return typed != 0
	case string:
		return typed != ""
	case []any:
		return len(typed) > 0
	case map[string]any:
		return len(typed) > 0
	}
	return true
}

// Current returns the value Next moved to.
func (s *Stream[T]) Current() T { return s.cur }

// Err returns the error that ended the stream, if any.
func (s *Stream[T]) Err() error { return s.err }

// Close closes the response body.
func (s *Stream[T]) Close() error {
	if s.decoder == nil {
		return nil
	}
	return s.decoder.Close()
}
