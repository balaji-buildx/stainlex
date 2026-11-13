package testutil

import (
	"net/http"
	"os"
	"strconv"
	"testing"
)

// CheckTestServer reports whether the mock server at url answers. When it
// does not, the test is skipped if SKIP_MOCK_TESTS is true, and fails if it is
// false; with SKIP_MOCK_TESTS unset, the test goes on.
func CheckTestServer(t *testing.T, url string) bool {
	if _, err := http.Get(url); err == nil {
		return true
	}
	const skipVariable = "SKIP_MOCK_TESTS"
	value, ok := os.LookupEnv(skipVariable)
	if !ok {
		return true
	}
	skip, err := strconv.ParseBool(value)
	if err != nil {
		t.Fatalf("strconv.ParseBool(os.LookupEnv(%s)) failed: %s", skipVariable, err)
	}
	if skip {
		t.Skip("The test will not run without a mock server running against your OpenAPI spec")
		return false
	}
	t.Errorf("The test will not run without a mock server running against your OpenAPI spec. You can set the environment variable %s to true to skip running any tests that require the mock server", skipVariable)
	return false
}
