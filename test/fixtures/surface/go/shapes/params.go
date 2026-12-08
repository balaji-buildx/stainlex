package demo

import "example.com/demo/param"

// V1Params is a v1 request body: `required` in the json tag marks a required field.
type V1Params struct {
	User   param.Field[string] `json:"user,required"`
	Tenant param.Field[string] `json:"tenant"`
}

// V2Params is a v2 request: param.Opt and omitzero mark optional fields.
type V2Params struct {
	Name   string          `json:"name"`
	Follow param.Opt[bool] `query:"follow,omitzero" json:"-"`
	Tail   param.Opt[int64] `query:"tail,omitzero" json:"-"`
	Limit  int64           `query:"limit,omitempty"`
	Trace  string          `header:"x-trace,omitzero"`
	ID     string          `path:"id,omitempty"`
	Plain  int64           `query:"plain"`
}
