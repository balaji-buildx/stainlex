package demo

import "example.com/demo/param"

// SealedService has an unexported method, so only this package implements it.
type SealedService interface {
	isSealed()
	Name() string
	Extra() string
}

// OpenService can be implemented by anyone.
type OpenService interface {
	Run() error
	Stop() error
}

// WasSealed is open in this version.
type WasSealed interface {
	Name() string
}

// WasOpen is sealed in this version.
type WasOpen interface {
	isSealed()
	Name() string
}

// Widget is a response and request struct.
type Widget struct {
	ID    string            `json:"id"`
	Code  int64             `json:"code"`
	Note  param.Opt[bool]   `json:"note,omitzero"`
	Size  string            `json:"size"`
	Label string            `json:"label,omitzero"`
}

// Describe is a new method of a struct.
func (w *Widget) Describe() string { return "" }

// Fetch loads a widget.
func Fetch(ctx string, count int64) error { return nil }

// Rename takes one argument.
func Rename(request string) error { return nil }

// Create is a new function.
func Create() error { return nil }

// LimitMax is a constant.
const LimitMax = 20

// Report is a response struct: plain json tags, no wrappers.
type Report struct {
	ID    string `json:"id"`
	Score int64  `json:"score"`
}

// V1Params is a v1 params struct.
type V1Params struct {
	User param.Field[string] `json:"user,required"`
	Org  param.Field[string] `json:"org,required"`
}
