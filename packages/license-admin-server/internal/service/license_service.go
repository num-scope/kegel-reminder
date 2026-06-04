package service

import (
	"context"
	"fmt"
	"strings"

	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dao"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/model"
	"kegel-reminder/license-admin-server/internal/utils"
)

// Defaults 生成签发页面默认预览值
func Defaults() dto.DefaultsResponse {
	return dto.DefaultsResponse{LicenseID: utils.NewUUIDv7(), KeyID: common.DefaultKeyID}
}

// CreateLicense 校验业务信息，使用指定密钥签名并保存授权记录
func CreateLicense(ctx context.Context, paths config.Paths, req dto.LicenseRequest) (*dto.LicenseResponse, error) {
	keyID := utils.NormalizeKeyID(req.KeyID, common.DefaultKeyID)
	if keyID == "" {
		return nil, fmt.Errorf("请输入密钥编号")
	}
	if _, err := dao.GetKeyRecordByKeyID(ctx, keyID); err != nil {
		return nil, fmt.Errorf("请选择已有密钥")
	}
	licenseID := strings.TrimSpace(req.LicenseID)
	if licenseID == "" {
		licenseID = utils.NewUUIDv7()
	}
	machineCode := utils.NormalizeMachineCode(req.MachineCode)
	if machineCode == "" {
		return nil, fmt.Errorf("请输入机器码")
	}
	plan := strings.TrimSpace(req.Plan)
	if plan == "" {
		plan = "lifetime"
	}
	expiresAt, err := utils.ParseExpiresAt(req.ExpiresAt)
	if err != nil {
		return nil, err
	}
	privateKey, err := LoadSigningPrivateKey(ctx, paths, keyID)
	if err != nil {
		return nil, err
	}

	now := utils.NowUnix()
	email := strings.TrimSpace(req.Email)
	var payloadEmail *string
	if email != "" {
		payloadEmail = &email
	}
	payload := dto.LicensePayload{
		Product:     common.ProductID,
		KeyID:       keyID,
		LicenseID:   licenseID,
		Email:       payloadEmail,
		Plan:        plan,
		IssuedAt:    now,
		ExpiresAt:   expiresAt,
		MachineCode: machineCode,
	}
	licenseKey, err := utils.SignLicense(payload, privateKey)
	if err != nil {
		return nil, err
	}
	record := &model.LicenseRecord{
		ID:          utils.NewUUIDv7(),
		LicenseID:   licenseID,
		KeyID:       keyID,
		Email:       email,
		MachineCode: machineCode,
		Plan:        plan,
		IssuedAt:    now,
		ExpiresAt:   expiresAt,
		LicenseKey:  licenseKey,
		Note:        strings.TrimSpace(req.Note),
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := dao.CreateLicenseRecord(ctx, record); err != nil {
		return nil, err
	}
	return &dto.LicenseResponse{Key: licenseKey, Payload: payload, Record: toRecordResponse(*record)}, nil
}
