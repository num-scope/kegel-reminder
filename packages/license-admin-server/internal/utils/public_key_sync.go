package utils

import (
	"fmt"
	"os"
	"regexp"
	"strings"
)

type AppPublicKey struct {
	ID    string `json:"id"`
	Value string `json:"value"`
}

var publicKeysBlockPattern = regexp.MustCompile(`const PUBLIC_KEYS_B64: &\[PublicKey\] = &\[[\s\S]*?\];`)
var publicKeyEntryPattern = regexp.MustCompile(`PublicKey\s*\{\s*id:\s*"([^"]+)"\s*,\s*value:\s*"([^"]+)"\s*,?\s*\}`)

// ReadAppPublicKeys 从桌面端 license.rs 中读取当前内置公钥列表
func ReadAppPublicKeys(path string) ([]AppPublicKey, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	block := publicKeysBlockPattern.Find(raw)
	if block == nil {
		return []AppPublicKey{}, nil
	}
	matches := publicKeyEntryPattern.FindAllStringSubmatch(string(block), -1)
	items := make([]AppPublicKey, 0, len(matches))
	for _, match := range matches {
		items = append(items, AppPublicKey{ID: match[1], Value: match[2]})
	}
	return items, nil
}

// SyncPublicKey 将指定 keyID 的公钥写入桌面端 license.rs
func SyncPublicKey(path string, keyID string, publicKeyB64 string) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	block := publicKeysBlockPattern.Find(raw)
	if block == nil {
		return fmt.Errorf("无法同步授权公钥")
	}

	items, err := ReadAppPublicKeys(path)
	if err != nil {
		return err
	}
	next := make([]AppPublicKey, 0, len(items)+1)
	for _, item := range items {
		if item.ID != keyID {
			next = append(next, item)
		}
	}
	next = append(next, AppPublicKey{ID: keyID, Value: publicKeyB64})

	var builder strings.Builder
	if len(next) == 1 {
		item := next[0]
		builder.WriteString("const PUBLIC_KEYS_B64: &[PublicKey] = &[PublicKey {\n")
		builder.WriteString(fmt.Sprintf("    id: \"%s\",\n", item.ID))
		builder.WriteString(fmt.Sprintf("    value: \"%s\",\n", item.Value))
		builder.WriteString("}];")
	} else {
		builder.WriteString("const PUBLIC_KEYS_B64: &[PublicKey] = &[\n")
		for _, item := range next {
			builder.WriteString("    PublicKey {\n")
			builder.WriteString(fmt.Sprintf("        id: \"%s\",\n", item.ID))
			builder.WriteString(fmt.Sprintf("        value: \"%s\",\n", item.Value))
			builder.WriteString("    },\n")
		}
		builder.WriteString("];")
	}

	updated := publicKeysBlockPattern.ReplaceAll(raw, []byte(builder.String()))
	return os.WriteFile(path, updated, 0o644)
}
