package param

import (
	"encoding/json"
	"fmt"
	"time"

	shimjson "stainlex.invalid/runtime/internal/encoding/json"
)

// NewOpt sets an optional param to v, which is sent even when it is the zero
// value.
func NewOpt[T comparable](v T) Opt[T] {
	return Opt[T]{Value: v, status: included}
}

// Null makes an optional param that sends the JSON value null.
//
// A struct is set to null with [NullStruct].
func Null[T comparable]() Opt[T] { return Opt[T]{status: null} }

// status is what an [Opt] sends: nothing, null, or its value.
type status int8

const (
	omitted status = iota
	null
	included
)

// Opt is an optional param of type T. Its zero value is omitted from the
// request; [Opt.Valid] reports whether it holds a value to send.
type Opt[T comparable] struct {
	Value T
	// status records whether the param is omitted, null, or set.
	status status
	opt
}

// Valid reports whether the param holds a value: it is neither null nor
// omitted.
//
// Test for an explicit null with [IsNull].
func (o Opt[T]) Valid() bool {
	switch o.status {
	case included:
		return true
	case null:
		return false
	default:
		// A literal Opt{Value: v} never went through NewOpt, but holds a value.
		return !o.isZero()
	}
}

// Or returns the param's value, or v when it holds none.
func (o Opt[T]) Or(v T) T {
	if !o.Valid() {
		return v
	}
	return o.Value
}

func (o Opt[T]) String() string {
	if o.null() {
		return "null"
	}
	if stringer, ok := any(o.Value).(fmt.Stringer); ok {
		return stringer.String()
	}
	return fmt.Sprintf("%v", o.Value)
}

// MarshalJSON writes the value, or null when the param holds none.
func (o Opt[T]) MarshalJSON() ([]byte, error) {
	if o.Valid() {
		return shimjson.Marshal(o.Value)
	}
	return []byte("null"), nil
}

// UnmarshalJSON reads null as an explicit null, and any other JSON as the
// value.
func (o *Opt[T]) UnmarshalJSON(data []byte) error {
	if string(data) == "null" {
		o.status = null
		return nil
	}
	var decoded *T
	if err := json.Unmarshal(data, &decoded); err != nil {
		return err
	}
	if decoded == nil {
		o.status = omitted
		return nil
	}
	o.Value, o.status = *decoded, included
	return nil
}

// MarshalJSONWithTimeLayout writes a time value in a format tag's layout,
// which the encoder cannot do through MarshalJSON because it caches each
// type's encoding. It returns nil for a null param or a T other than
// [time.Time]; prefer [Opt.MarshalJSON] elsewhere.
func (o Opt[T]) MarshalJSONWithTimeLayout(format string) []byte {
	if o.null() {
		return nil
	}
	value, isTime := any(o.Value).(time.Time)
	if !isTime {
		return nil
	}
	encoded, err := shimjson.Marshal(value.Format(shimjson.TimeLayout(format)))
	if err != nil {
		return nil
	}
	return encoded
}

func (o Opt[T]) null() bool   { return o.status == null }
func (o Opt[T]) isZero() bool { return o == Opt[T]{} }

// opt keeps [Optional] to the types of this package: only they embed it.
type opt struct{}

func (opt) implOpt() {}

// Optional is any [Opt], for the codecs of this SDK.
type Optional interface {
	Valid() bool
	null() bool

	isZero() bool
	implOpt()
}
