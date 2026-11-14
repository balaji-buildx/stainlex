// Package shims stands in for standard library calls the vendored encoding/json makes that are
// newer than the Go version an SDK declares.
package shims

import "reflect"

// OverflowInt reports whether x cannot be held by the signed integer type t, as
// reflect.Type.OverflowInt does from Go 1.23.
func OverflowInt(t reflect.Type, x int64) bool {
	return reflect.Zero(t).OverflowInt(x)
}

// OverflowUint reports whether x cannot be held by the unsigned integer type t, as
// reflect.Type.OverflowUint does from Go 1.23.
func OverflowUint(t reflect.Type, x uint64) bool {
	return reflect.Zero(t).OverflowUint(x)
}
