package utils

import (
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"fmt"

	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dto"
)

// SignLicense 将授权 payload 序列化并用 Ed25519 签名为 License Key
func SignLicense(payload dto.LicensePayload, privateKey ed25519.PrivateKey) (string, error) {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	signature := ed25519.Sign(privateKey, payloadBytes)
	return fmt.Sprintf(
		"%s.%s.%s",
		common.LicensePrefix,
		base64.RawURLEncoding.EncodeToString(payloadBytes),
		base64.RawURLEncoding.EncodeToString(signature),
	), nil
}
