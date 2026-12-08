package apiquery

import (
	"net/url"
	"reflect"
	"time"
)

// MarshalWithSettings encodes params as URL query values, with nested objects
// and arrays written as settings say. It returns nil for a nil value, and nil
// with the error when a value fails to encode.
func MarshalWithSettings(value any, settings QuerySettings) (url.Values, error) {
	reflected := reflect.ValueOf(value)
	if !reflected.IsValid() {
		return nil, nil
	}
	root := encoder{dateFormat: time.RFC3339, root: true, settings: settings}
	pairs, err := root.typeEncoder(reflected.Type())("", reflected)
	if err != nil {
		return nil, err
	}
	values := url.Values{}
	for _, pair := range pairs {
		values.Add(pair.key, pair.value)
	}
	return values, nil
}

// Marshal encodes params as URL query values, with the default settings.
func Marshal(value any) (url.Values, error) {
	return MarshalWithSettings(value, QuerySettings{})
}

// Queryer is params that encode themselves as URL query values.
type Queryer interface {
	URLQuery() (url.Values, error)
}

// QuerySettings say how nested objects and arrays are written in a query.
type QuerySettings struct {
	NestedFormat NestedQueryFormat
	ArrayFormat  ArrayQueryFormat
}

// NestedQueryFormat is how a nested object's key is written.
type NestedQueryFormat int

const (
	// NestedQueryFormatBrackets writes `a[b]`.
	NestedQueryFormatBrackets NestedQueryFormat = iota
	// NestedQueryFormatDots writes `a.b`.
	NestedQueryFormatDots
)

// ArrayQueryFormat is how an array is written.
type ArrayQueryFormat int

const (
	// ArrayQueryFormatComma writes `a=x,y`.
	ArrayQueryFormatComma ArrayQueryFormat = iota
	// ArrayQueryFormatRepeat writes `a=x&a=y`.
	ArrayQueryFormatRepeat
	// ArrayQueryFormatIndices would write `a[0]=x&a[1]=y`; this runtime does
	// not encode it.
	ArrayQueryFormatIndices
	// ArrayQueryFormatBrackets writes `a[]=x&a[]=y`.
	ArrayQueryFormatBrackets
)
