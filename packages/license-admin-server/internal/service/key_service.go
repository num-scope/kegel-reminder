package service

import (
	"context"
	"crypto/ed25519"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dao"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/model"
	"kegel-reminder/license-admin-server/internal/utils"
)

// EnsureDefaultKey 确保默认签名密钥存在，并同步公钥到桌面应用
func EnsureDefaultKey(ctx context.Context, paths config.Paths) error {
	if err := os.MkdirAll(paths.KeyStoreDir, 0o755); err != nil {
		return err
	}
	if err := migrateDefaultKeyFiles(paths); err != nil {
		return err
	}
	privateFile := defaultPrivateFile()
	publicFile := defaultPublicFile()
	privatePath, err := resolveKeyFilePath(paths, privateFile)
	if err != nil {
		return err
	}
	publicPath, err := resolveKeyFilePath(paths, publicFile)
	if err != nil {
		return err
	}
	if !fileExists(privatePath) {
		pair, err := utils.GenerateKeyPair()
		if err != nil {
			return err
		}
		if err := utils.SavePrivateKey(privatePath, pair.PrivateKey); err != nil {
			return err
		}
		if err := utils.SavePublicKey(publicPath, pair.PublicKey); err != nil {
			return err
		}
	}
	privateKey, publicKey, err := utils.LoadPrivateKey(privatePath)
	if err != nil {
		return err
	}
	_ = privateKey
	publicKeyB64 := utils.PublicKeyB64(publicKey)
	if err := utils.SavePublicKey(publicPath, publicKey); err != nil {
		return err
	}
	if err := utils.SyncPublicKey(paths.AppLicenseSource, common.DefaultKeyID, publicKeyB64); err != nil {
		return err
	}
	return saveKeyRecord(ctx, common.DefaultKeyID, privateFile, publicFile, publicKeyB64)
}

// CreateKey 创建轮换签名密钥，保存文件和数据库记录后同步公钥
func CreateKey(ctx context.Context, paths config.Paths, req dto.KeyCreateRequest) (*dto.KeyResponse, error) {
	keyID := utils.NormalizeKeyID(req.KeyID, "")
	if keyID == "" {
		return nil, fmt.Errorf("请输入密钥编号")
	}
	if keyID == common.DefaultKeyID {
		return nil, fmt.Errorf("main 是默认密钥编号，新建密钥请使用新的编号")
	}
	if err := os.MkdirAll(paths.KeyStoreDir, 0o755); err != nil {
		return nil, err
	}
	privateFile := rotatingPrivateFile(keyID)
	publicFile := rotatingPublicFile(keyID)
	privatePath, err := resolveKeyFilePath(paths, privateFile)
	if err != nil {
		return nil, err
	}
	publicPath, err := resolveKeyFilePath(paths, publicFile)
	if err != nil {
		return nil, err
	}
	if fileExists(privatePath) || fileExists(publicPath) {
		return nil, fmt.Errorf("这个密钥编号已经存在")
	}
	pair, err := utils.GenerateKeyPair()
	if err != nil {
		return nil, err
	}
	if err := utils.SavePrivateKey(privatePath, pair.PrivateKey); err != nil {
		return nil, err
	}
	if err := utils.SavePublicKey(publicPath, pair.PublicKey); err != nil {
		return nil, err
	}
	publicKeyB64 := utils.PublicKeyB64(pair.PublicKey)
	if err := utils.SyncPublicKey(paths.AppLicenseSource, keyID, publicKeyB64); err != nil {
		return nil, err
	}
	if err := saveKeyRecord(ctx, keyID, privateFile, publicFile, publicKeyB64); err != nil {
		return nil, err
	}
	keys, err := ListKeys(ctx, paths)
	if err != nil {
		return nil, err
	}
	for _, item := range keys.Files {
		if item.KeyID == keyID {
			return &item, nil
		}
	}
	return nil, common.ErrNotFound
}

// ListKeys 返回可签发密钥和桌面应用已内置的公钥编号
func ListKeys(ctx context.Context, paths config.Paths) (*dto.KeysResponse, error) {
	if err := EnsureDefaultKey(ctx, paths); err != nil {
		return nil, err
	}
	items, err := dao.ListKeyRecords(ctx)
	if err != nil {
		return nil, err
	}
	publicKeys, err := utils.ReadAppPublicKeys(paths.AppLicenseSource)
	if err != nil {
		return nil, err
	}
	builtIn := make(map[string]bool)
	publicResponses := make([]dto.PublicKeyResponse, 0, len(publicKeys))
	for _, item := range publicKeys {
		builtIn[item.ID] = true
		publicResponses = append(publicResponses, dto.PublicKeyResponse{ID: item.ID, Value: item.Value})
	}
	files := make([]dto.KeyResponse, 0, len(items))
	for _, item := range items {
		files = append(files, toKeyResponse(item, builtIn[item.KeyID]))
	}
	return &dto.KeysResponse{Files: files, PublicKeys: publicResponses}, nil
}

// LoadSigningPrivateKey 加载指定签名私钥，并确保对应公钥已同步到桌面应用
func LoadSigningPrivateKey(ctx context.Context, paths config.Paths, keyID string) (ed25519.PrivateKey, error) {
	item, err := dao.GetKeyRecordByKeyID(ctx, keyID)
	if err != nil {
		return nil, fmt.Errorf("请选择已有密钥")
	}
	privateFile := strings.TrimSpace(item.PrivateFile)
	if privateFile == "" {
		privateFile = fallbackPrivateFile(item.KeyID)
	}
	privatePath, err := resolveKeyFilePath(paths, privateFile)
	if err != nil {
		return nil, err
	}
	privateKey, publicKey, err := utils.LoadPrivateKey(privatePath)
	if err != nil {
		return nil, err
	}
	publicKeyB64 := utils.PublicKeyB64(publicKey)
	if publicFile := strings.TrimSpace(item.PublicFile); publicFile != "" {
		if publicPath, err := resolveKeyFilePath(paths, publicFile); err == nil {
			_ = utils.SavePublicKey(publicPath, publicKey)
		}
	}
	if err := utils.SyncPublicKey(paths.AppLicenseSource, keyID, publicKeyB64); err != nil {
		return nil, err
	}
	return privateKey, nil
}

// saveKeyRecord 新建或更新密钥索引，文件路径只保存相对 .license 的可迁移形式
func saveKeyRecord(ctx context.Context, keyID string, privateFile string, publicFile string, publicKeyB64 string) error {
	now := utils.NowUnix()
	item, err := dao.GetKeyRecordByKeyID(ctx, keyID)
	if err != nil {
		item = &model.KeyRecord{ID: utils.NewUUIDv7(), KeyID: keyID, CreatedAt: now}
	}
	item.PrivateFile = normalizeKeyFile(privateFile)
	item.PublicFile = normalizeKeyFile(publicFile)
	item.PublicKeyB64 = publicKeyB64
	item.Active = true
	item.UpdatedAt = now
	return dao.SaveKeyRecord(ctx, item)
}

// toKeyResponse 将密钥模型转换为前端展示结构
func toKeyResponse(item model.KeyRecord, builtIn bool) dto.KeyResponse {
	return dto.KeyResponse{
		ID: item.ID, KeyID: item.KeyID, PrivateFile: item.PrivateFile, PublicFile: item.PublicFile,
		PublicKeyB64: item.PublicKeyB64, Active: item.Active, BuiltIn: builtIn, CreatedAt: item.CreatedAt,
	}
}

func fileExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

func defaultPrivateFile() string {
	return rotatingPrivateFile(common.DefaultKeyID)
}

func defaultPublicFile() string {
	return rotatingPublicFile(common.DefaultKeyID)
}

func rotatingPrivateFile(keyID string) string {
	return filepath.ToSlash(filepath.Join("keys", keyID+".private.pem"))
}

func rotatingPublicFile(keyID string) string {
	return filepath.ToSlash(filepath.Join("keys", keyID+".public.pem"))
}

func fallbackPrivateFile(keyID string) string {
	return rotatingPrivateFile(keyID)
}

// migrateDefaultKeyFiles 将早期默认密钥文件迁移到 keys/main.*.pem 结构
func migrateDefaultKeyFiles(paths config.Paths) error {
	legacyPrivate := filepath.Join(paths.LicenseDir, "license-private.pem")
	legacyPublic := filepath.Join(paths.LicenseDir, "license-public.pem")
	if err := moveFileIfNeeded(legacyPrivate, paths.DefaultPrivatePath); err != nil {
		return err
	}
	return moveFileIfNeeded(legacyPublic, paths.DefaultPublicPath)
}

// moveFileIfNeeded 在目标不存在时移动旧文件，已迁移时保持幂等
func moveFileIfNeeded(from string, to string) error {
	if !fileExists(from) || fileExists(to) {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(to), 0o755); err != nil {
		return err
	}
	return os.Rename(from, to)
}

func normalizeKeyFile(value string) string {
	return filepath.ToSlash(filepath.Clean(filepath.FromSlash(strings.TrimSpace(value))))
}

// resolveKeyFilePath 将数据库里的相对密钥路径解析到 .license 目录内
func resolveKeyFilePath(paths config.Paths, file string) (string, error) {
	file = normalizeKeyFile(file)
	if file == "" || file == "." || filepath.IsAbs(file) || strings.HasPrefix(file, "..") {
		return "", fmt.Errorf("签名密钥无效")
	}
	resolved := filepath.Join(paths.LicenseDir, filepath.FromSlash(file))
	base, err := filepath.Abs(paths.LicenseDir)
	if err != nil {
		return "", err
	}
	abs, err := filepath.Abs(resolved)
	if err != nil {
		return "", err
	}
	if abs != base && !strings.HasPrefix(abs, base+string(filepath.Separator)) {
		return "", fmt.Errorf("签名密钥无效")
	}
	return abs, nil
}
