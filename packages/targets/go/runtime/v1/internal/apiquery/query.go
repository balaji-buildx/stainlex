package apiquery

import (
	"net/url"
	"reflect"
	"time"
)

// MarshalWithSettings encodes params as URL query values, with nested objects
// and arrays written as settings say. It returns nil for a nil value.
func MarshalWithSettings(value interface{}, settings QuerySettings) url.Values {
	reflected := reflect.ValueOf(value)
	if !reflected.IsValid() {
		return nil
	}
	root := encoder{dateFormat: time.RFC3339, root: true, settings: settings}
	values := url.Values{}
	for _, pair := range root.typeEncoder(reflected.Type())("", reflected) {
		values.Add(pair.key, pair.value)
	}
	return values
}

// Marshal encodes params as URL query values, with the default settings.
func Marshal(value interface{}) url.Values {
	return MarshalWithSettings(value, QuerySettings{})
}

// Queryer is params that encode themselves as URL query values.
type Queryer interface {
	URLQuery() url.Values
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
	// ArrayQueryFormatIndices writes `a[0]=x&a[1]=y`.
	ArrayQueryFormatIndices
	// ArrayQueryFormatBrackets writes `a[]=x&a[]=y`.
	ArrayQueryFormatBrackets
)
