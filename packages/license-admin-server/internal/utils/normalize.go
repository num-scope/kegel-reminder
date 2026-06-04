package utils

import (
	"regexp"
	"strings"
)

var keyIDCleaner = regexp.MustCompile(`[^a-zA-Z0-9_-]`)

// NormalizeKeyID 清洗密钥编号，只保留适合文件名和代码常量的字符
func NormalizeKeyID(value string, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		value = fallback
	}
	return strings.ToLower(keyIDCleaner.ReplaceAllString(value, ""))
}

// NormalizeMachineCode 清洗机器码，允许用户复制时带空格或换行
func NormalizeMachineCode(value string) string {
	return strings.ToUpper(strings.Join(strings.Fields(strings.TrimSpace(value)), ""))
}
