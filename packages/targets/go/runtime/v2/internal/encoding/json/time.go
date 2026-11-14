package json

import (
	"reflect"
	"time"
)

// TimeMarshaler is a value that encodes itself as JSON with a given time layout, which comes from
// the format tag of the struct field holding it. A nil result falls back to MarshalJSON.
type TimeMarshaler interface {
	MarshalJSONWithTimeLayout(string) []byte
}

// TimeLayout returns the Go time layout for a format tag: RFC 3339 for none or "date-time", the
// date alone for "date", and any other value as a layout itself.
func TimeLayout(format string) string {
	switch format {
	case "", "date-time":
		return time.RFC3339
	case "date":
		return time.DateOnly
	default:
		return format
	}
}

var timeType = reflect.TypeFor[time.Time]()

// encodeTime encodes a time.Time as a JSON string in the layout of the field holding it.
func encodeTime(e *encodeState, v reflect.Value, opts encOpts) {
	formatted := v.Interface().(time.Time).Format(TimeLayout(opts.timefmt))
	stringEncoder(e, reflect.ValueOf(formatted), opts)
}

// withTimeLayout wraps a field's encoder so that the values it encodes see the field's time layout.
func withTimeLayout(timefmt string, encode encoderFunc) encoderFunc {
	return func(e *encodeState, v reflect.Value, opts encOpts) {
		opts.timefmt = timefmt
		encode(e, v, opts)
	}
}

// encodeTimeMarshaler encodes a TimeMarshaler with the current time layout, and reports whether it
// did; a value that is not one, or returns nil, is left to MarshalJSON.
func encodeTimeMarshaler(e *encodeState, v reflect.Value, opts encOpts) bool {
	marshaler, ok := v.Interface().(TimeMarshaler)
	if !ok {
		return false
	}
	b := marshaler.MarshalJSONWithTimeLayout(opts.timefmt)
	if b == nil {
		return false
	}
	e.Grow(len(b))
	out, err := appendMarshalerOutput(e.AvailableBuffer(), b, opts)
	if err != nil {
		e.error(&MarshalerError{v.Type(), err, "MarshalJSONWithTimeLayout"})
	}
	e.Write(out)
	return true
}
