// Package sentinel keeps one null value per map or slice type: a non-nil map or slice that the
// vendored encoding/json encodes as null, so an SDK can send an explicit null where Go's nil means
// "omitted".
package sentinel

import (
	"reflect"
	"sync"
)

// null is the sentinel of one type, with the address its encoding is recognised by.
type null struct {
	value   any
	address uintptr
}

// nulls holds each type's sentinel, by reflect.Type.
var nulls sync.Map

// NewNullSentinel returns the null sentinel of T, a map or slice type, making it with mk the first
// time T is asked for. Every later call returns the same value.
func NewNullSentinel[T any](mk func() T) T {
	t := reflect.TypeFor[T]()
	stored, found := nulls.Load(t)
	if !found {
		value := mk()
		stored, _ = nulls.LoadOrStore(t, null{value: value, address: reflect.ValueOf(value).Pointer()})
	}
	return stored.(null).value.(T)
}

// IsValueNull reports whether v is the null sentinel of its type. It is for the encoder's use.
func IsValueNull(v reflect.Value) bool {
	return isNullOf(v.Type(), v)
}

// IsNull reports whether v is the null sentinel of T.
func IsNull[T any](v T) bool {
	return isNullOf(reflect.TypeFor[T](), reflect.ValueOf(v))
}

// isNullOf reports whether v, of the map or slice type t, is t's sentinel.
func isNullOf(t reflect.Type, v reflect.Value) bool {
	switch t.Kind() {
	case reflect.Map, reflect.Slice:
		stored, found := nulls.Load(t)
		return found && v.Pointer() == stored.(null).address
	}
	return false
}
