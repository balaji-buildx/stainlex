// File generated from our OpenAPI spec by Stainless. See CONTRIBUTING.md for details.

package requestconfig

import (
	"fmt"
	"net/http"
	"strings"
)

// SecurityAlternative is one set of security schemes an operation accepts
// together, each with the scopes it asks of its scheme.
type SecurityAlternative map[string][]string

// securityScheme is one of the client's security schemes: the options that
// supply it, whether they are all set, the header or query parameter its
// credential is sent in, and the value its option sent there. An OAuth2
// client-credentials scheme names none: its middleware sends the token only
// when the scheme is selected.
type securityScheme struct {
	name    string
	options string
	isSet   func(*RequestConfig) bool
	header  string
	query   string
	sent    func(*RequestConfig) string
}

// securitySchemes are the client's security schemes that an option supplies,
// in the order it declares them.
// stainlex:slot security-schemes

// WithSecurity sends only the credentials of an operation's first alternative
// whose credentials are all set, and leaves every other scheme's out of the
// request. With no such alternative, the request fails before it is sent. A
// method gives it last, after every option that sets a credential.
func WithSecurity(alternatives ...SecurityAlternative) RequestOption {
	return RequestOptionFunc(func(r *RequestConfig) error {
		choices := []string{}
		for _, alternative := range alternatives {
			schemes := pickSecuritySchemes(alternative)
			if len(schemes) < len(alternative) {
				continue
			}
			isSet := true
			options := []string{}
			for _, scheme := range schemes {
				isSet = isSet && scheme.isSet(r)
				options = append(options, scheme.options)
			}
			if isSet {
				r.selectedSecurity = alternative
				omitUnselectedSchemes(r, alternative)
				return nil
			}
			choices = append(choices, strings.Join(options, " and "))
		}
		return fmt.Errorf("no credentials for this request: set %s", strings.Join(choices, ", or "))
	})
}

// SchemeScopes reports whether a request sends a scheme's credential, and the
// scopes to ask for: those of the alternative [WithSecurity] picked, or
// rootScopes for a request that gave no alternatives.
func SchemeScopes(r *RequestConfig, scheme string, rootScopes []string) ([]string, bool) {
	if r.selectedSecurity == nil {
		return rootScopes, true
	}
	scopes, ok := r.selectedSecurity[scheme]
	return scopes, ok
}

// pickSecuritySchemes returns the client's schemes an alternative names, in the
// order the client declares them. A name the client has no scheme for is left
// out, so the alternative can never be satisfied.
func pickSecuritySchemes(alternative SecurityAlternative) []securityScheme {
	picked := []securityScheme{}
	for _, scheme := range securitySchemes {
		if _, ok := alternative[scheme.name]; ok {
			picked = append(picked, scheme)
		}
	}
	return picked
}

// omitUnselectedSchemes leaves the credential of every scheme the alternative
// does not name out of the request. Only the value the scheme's option sent is
// removed, so a parameter or a caller's header of the same name is still sent.
// A header credential is removed even when it is empty, as an option given ""
// still wrote it; a query key is read only once it is set.
func omitUnselectedSchemes(r *RequestConfig, alternative SecurityAlternative) {
	for _, scheme := range securitySchemes {
		if _, ok := alternative[scheme.name]; ok || scheme.sent == nil || (scheme.query != "" && !scheme.isSet(r)) {
			continue
		}
		sent := scheme.sent(r)
		if scheme.header != "" {
			values := r.Request.Header.Values(scheme.header)
			r.Request.Header.Del(scheme.header)
			for _, value := range removeValue(values, sent) {
				r.Request.Header.Add(scheme.header, value)
			}
		}
		if query := r.Request.URL.Query(); scheme.query != "" && query.Has(scheme.query) {
			query[scheme.query] = removeValue(query[scheme.query], sent)
			if len(query[scheme.query]) == 0 {
				query.Del(scheme.query)
			}
			r.Request.URL.RawQuery = query.Encode()
		}
	}
}

// removeValue returns the values without the first one equal to sent.
func removeValue(values []string, sent string) []string {
	for i, value := range values {
		if value == sent {
			return append(values[:i:i], values[i+1:]...)
		}
	}
	return values
}

// basicAuthorization is the Authorization header of basic credentials, as the
// standard library writes it.
func basicAuthorization(username string, password string) string {
	basic := &http.Request{Header: http.Header{}}
	basic.SetBasicAuth(username, password)
	return basic.Header.Get("Authorization")
}
