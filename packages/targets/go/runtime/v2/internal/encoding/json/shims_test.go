package json

import (
	"testing"
	"time"

	"stainlex.invalid/runtime/internal/encoding/json/sentinel"
)

type point struct {
	X int `json:"x"`
}

type omitZeroHolder struct {
	Origin point  `json:"origin,omitzero"`
	Name   string `json:"name"`
}

type spacedMarshaler struct{}

func (spacedMarshaler) MarshalJSON() ([]byte, error) {
	return []byte(`{ "a" : 1 }`), nil
}

type labels map[string]string

type labelsHolder struct {
	Labels labels `json:"labels"`
}

type datedHolder struct {
	Day   time.Time `json:"day" format:"date"`
	Stamp time.Time `json:"stamp"`
}

func requireMarshal(t *testing.T, v any, want string, opts ...Option) {
	t.Helper()
	got, err := Marshal(v, opts...)
	if err != nil {
		t.Fatalf("Marshal(%#v) failed: %v", v, err)
	}
	if string(got) != want {
		t.Fatalf("Marshal(%#v) = %s, want %s", v, got, want)
	}
}

func TestOmitZeroOmitsAZeroStruct(t *testing.T) {
	requireMarshal(t, omitZeroHolder{Name: "n"}, `{"name":"n"}`)
	requireMarshal(t, omitZeroHolder{Origin: point{X: 1}}, `{"origin":{"x":1},"name":""}`)
}

func TestSentinelNullEncodesAsNull(t *testing.T) {
	null := sentinel.NewNullSentinel(func() labels { return make(labels, 1) })
	if !sentinel.IsNull(null) {
		t.Fatal("the sentinel is not recognised as null")
	}
	requireMarshal(t, labelsHolder{Labels: null}, `{"labels":null}`)
	requireMarshal(t, labelsHolder{Labels: labels{}}, `{"labels":{}}`)
}

func TestSkipCompactionKeepsRawSpacing(t *testing.T) {
	requireMarshal(t, spacedMarshaler{}, `{ "a" : 1 }`, WithSkipCompaction(true))
	requireMarshal(t, spacedMarshaler{}, `{"a":1}`)
}

func TestTimeFieldsUseTheirFormatTag(t *testing.T) {
	moment := time.Date(2026, 11, 14, 9, 30, 0, 500, time.UTC)
	requireMarshal(t, datedHolder{Day: moment, Stamp: moment},
		`{"day":"2026-11-14","stamp":"2026-11-14T09:30:00Z"}`)
}
