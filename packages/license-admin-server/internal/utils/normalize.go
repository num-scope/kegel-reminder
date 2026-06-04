package utils

import (
	"regexp"
	"strings"
)

var keyIDCleaner = regexp.MustCompile(`[^a-zA-Z0-9_-]`)

func NormalizeKeyID(value string, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		value = fallback
	}
	return strings.ToLower(keyIDCleaner.ReplaceAllString(value, ""))
}

func NormalizeMachineCode(value string) string {
	return strings.ToUpper(strings.Join(strings.Fields(strings.TrimSpace(value)), ""))
}
