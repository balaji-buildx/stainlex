// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package jsonl

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
)

// Stream decodes the lines of a JSON Lines response into a T, as the SDK's
// event handlers say.
type Stream[T any] struct {
	rc   io.ReadCloser
	scn  *bufio.Scanner
	cur  T
	err  error
	done bool
}

// NewStream wraps a response's body, or the error that stopped the request.
func NewStream[T any](res *http.Response, err error) *Stream[T] {
	if err != nil {
		return &Stream[T]{err: err}
	}
	if res == nil || res.Body == nil {
		return &Stream[T]{err: fmt.Errorf("No streaming response body")}
	}
	return &Stream[T]{rc: res.Body, scn: bufio.NewScanner(res.Body)}
}

// Next moves to the next value, and reports false at the end of the stream
// or on an error. Read the value with Stream.Current and the error with
// Stream.Err.
func (s *Stream[T]) Next() bool {
	if s.err != nil || s.done {
		return false
	}
	for s.scn.Scan() {
		// Each line that is not blank is one value.
		if len(bytes.TrimSpace(s.scn.Bytes())) == 0 {
			continue
		}
		// stainlex:slot jsonl-line-handlers
	}
	s.err = s.scn.Err()
	return false
}

// drain reads the rest of the stream and drops it, so the connection is read
// to its end.
func (s *Stream[T]) drain() bool {
	for s.scn.Scan() {
	}
	s.done = true
	s.err = s.scn.Err()
	return false
}

// stop ends the stream and closes the connection without reading the rest.
func (s *Stream[T]) stop() bool {
	s.done = true
	s.err = s.rc.Close()
	return false
}

// eventError is the error a line stands for: the line, or the value of
// errorProperty in it when the line has that property.
func eventError(data []byte, errorProperty string) error {
	var fields map[string]json.RawMessage
	if errorProperty != "" && json.Unmarshal(data, &fields) == nil {
		if value, ok := fields[errorProperty]; ok {
			data = value
		}
	}
	return fmt.Errorf("received error while streaming: %s", string(data))
}

// propertyError is the error a line carries in errorProperty when that
// property is present and truthy, else nil.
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
	if s.rc == nil {
		return nil
	}
	return s.rc.Close()
}
