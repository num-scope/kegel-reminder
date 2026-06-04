package service

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/bcrypt"

	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dao"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/model"
	"kegel-reminder/license-admin-server/internal/utils"
)

const adminSessionTTLSeconds int64 = 7 * 24 * 60 * 60

// AuthStatus 判断后台是否需要初始化，并在 token 有效时返回当前用户
func AuthStatus(ctx context.Context, token string) (*dto.AuthStatusResponse, error) {
	setupRequired, err := IsAdminSetupRequired(ctx)
	if err != nil {
		return nil, err
	}
	status := &dto.AuthStatusResponse{SetupRequired: setupRequired, Authenticated: false}
	if strings.TrimSpace(token) == "" {
		return status, nil
	}
	profile, err := ValidateAdminSession(ctx, token)
	if err != nil {
		return status, nil
	}
	status.Authenticated = true
	status.User = profile
	return status, nil
}

// IsAdminSetupRequired 判断是否还没有任何管理员账号
func IsAdminSetupRequired(ctx context.Context) (bool, error) {
	total, err := dao.CountAdminUsers(ctx)
	if err != nil {
		return false, err
	}
	return total == 0, nil
}

// SetupAdmin 仅允许首次初始化时创建管理员并直接登录
func SetupAdmin(ctx context.Context, req dto.SetupAdminRequest) (*dto.LoginResponse, error) {
	setupRequired, err := IsAdminSetupRequired(ctx)
	if err != nil {
		return nil, err
	}
	if !setupRequired {
		return nil, fmt.Errorf("管理员已初始化")
	}
	createReq := dto.CreateAdminUserRequest{Email: req.Email, Username: req.Username, Password: req.Password}
	user, err := createAdminUser(ctx, createReq, "admin")
	if err != nil {
		return nil, err
	}
	return createLoginSession(ctx, user)
}

// LoginAdmin 校验管理员邮箱和密码，并记录最后登录时间
func LoginAdmin(ctx context.Context, req dto.LoginRequest) (*dto.LoginResponse, error) {
	email := normalizeEmail(req.Email)
	if email == "" || strings.TrimSpace(req.Password) == "" {
		return nil, fmt.Errorf("请输入邮箱和密码")
	}
	user, err := dao.GetAdminUserByEmail(ctx, email)
	if err != nil {
		return nil, fmt.Errorf("邮箱或密码不正确")
	}
	if !user.Active {
		return nil, fmt.Errorf("账号已停用")
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, fmt.Errorf("邮箱或密码不正确")
	}
	now := utils.NowUnix()
	user.LastLoginAt = &now
	user.UpdatedAt = now
	if err := dao.SaveAdminUser(ctx, user); err != nil {
		return nil, err
	}
	resp := toAdminUserResponse(*user)
	return createLoginSession(ctx, &resp)
}

// LogoutAdmin 删除当前 token 对应的会话，空 token 视为已退出
func LogoutAdmin(ctx context.Context, token string) error {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil
	}
	return dao.DeleteAdminSessionByTokenHash(ctx, hashAdminToken(token))
}

// ValidateAdminSession 校验请求头 token，并拒绝过期或已停用用户
func ValidateAdminSession(ctx context.Context, token string) (*dto.AdminUserResponse, error) {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil, common.ErrNotFound
	}
	now := utils.NowUnix()
	_ = dao.DeleteExpiredAdminSessions(ctx, now)
	session, err := dao.GetAdminSessionByTokenHash(ctx, hashAdminToken(token))
	if err != nil {
		return nil, err
	}
	if session.ExpiresAt <= now {
		_ = dao.DeleteAdminSessionByTokenHash(ctx, session.TokenHash)
		return nil, common.ErrNotFound
	}
	user, err := dao.GetAdminUserByID(ctx, session.UserID)
	if err != nil {
		return nil, err
	}
	if !user.Active {
		return nil, common.ErrNotFound
	}
	resp := toAdminUserResponse(*user)
	return &resp, nil
}

// ListAdminUsers 返回后台用户列表
func ListAdminUsers(ctx context.Context) ([]dto.AdminUserResponse, error) {
	items, err := dao.ListAdminUsers(ctx)
	if err != nil {
		return nil, err
	}
	list := make([]dto.AdminUserResponse, 0, len(items))
	for _, item := range items {
		list = append(list, toAdminUserResponse(item))
	}
	return list, nil
}

// CreateAdminUser 创建普通管理员用户
func CreateAdminUser(ctx context.Context, req dto.CreateAdminUserRequest) (*dto.AdminUserResponse, error) {
	return createAdminUser(ctx, req, "admin")
}

// UpdateAdminUser 更新用户名或启停状态，并保护最后一个可用管理员
func UpdateAdminUser(ctx context.Context, id string, req dto.UpdateAdminUserRequest) (*dto.AdminUserResponse, error) {
	item, err := dao.GetAdminUserByID(ctx, id)
	if err != nil {
		return nil, err
	}
	username := strings.TrimSpace(req.Username)
	if username != "" {
		item.Username = username
	}
	if req.Active != nil {
		if !*req.Active && item.Active {
			if err := ensureCanDisableAdmin(ctx); err != nil {
				return nil, err
			}
		}
		item.Active = *req.Active
		if !item.Active {
			_ = dao.DeleteAdminSessionsByUserID(ctx, item.ID)
		}
	}
	item.UpdatedAt = utils.NowUnix()
	if err := dao.SaveAdminUser(ctx, item); err != nil {
		return nil, err
	}
	resp := toAdminUserResponse(*item)
	return &resp, nil
}

// ResetAdminUserPassword 重置密码后清理该用户所有旧会话
func ResetAdminUserPassword(ctx context.Context, id string, req dto.ResetAdminUserPasswordRequest) error {
	password := strings.TrimSpace(req.Password)
	if err := validateAdminPassword(password); err != nil {
		return err
	}
	item, err := dao.GetAdminUserByID(ctx, id)
	if err != nil {
		return err
	}
	hash, err := hashAdminPassword(password)
	if err != nil {
		return err
	}
	item.PasswordHash = hash
	item.UpdatedAt = utils.NowUnix()
	if err := dao.SaveAdminUser(ctx, item); err != nil {
		return err
	}
	return dao.DeleteAdminSessionsByUserID(ctx, item.ID)
}

// DeleteAdminUser 删除用户前确保不会删掉最后一个可用管理员
func DeleteAdminUser(ctx context.Context, id string) error {
	item, err := dao.GetAdminUserByID(ctx, id)
	if err != nil {
		return err
	}
	if item.Active {
		if err := ensureCanDisableAdmin(ctx); err != nil {
			return err
		}
	}
	if err := dao.DeleteAdminSessionsByUserID(ctx, item.ID); err != nil {
		return err
	}
	return dao.DeleteAdminUser(ctx, item.ID)
}

// createAdminUser 统一创建管理员用户，包含邮箱归一化、密码校验和唯一性检查
func createAdminUser(ctx context.Context, req dto.CreateAdminUserRequest, role string) (*dto.AdminUserResponse, error) {
	email := normalizeEmail(req.Email)
	username := strings.TrimSpace(req.Username)
	password := strings.TrimSpace(req.Password)
	if email == "" {
		return nil, fmt.Errorf("请输入邮箱")
	}
	if username == "" {
		username = email
	}
	if err := validateAdminPassword(password); err != nil {
		return nil, err
	}
	if _, err := dao.GetAdminUserByEmail(ctx, email); err == nil {
		return nil, fmt.Errorf("这个邮箱已经存在")
	} else if !errors.Is(err, common.ErrNotFound) {
		return nil, err
	}
	hash, err := hashAdminPassword(password)
	if err != nil {
		return nil, err
	}
	now := utils.NowUnix()
	item := &model.AdminUser{
		ID:           utils.NewUUIDv7(),
		Email:        email,
		Username:     username,
		PasswordHash: hash,
		Role:         role,
		Active:       true,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := dao.CreateAdminUser(ctx, item); err != nil {
		return nil, err
	}
	resp := toAdminUserResponse(*item)
	return &resp, nil
}

// createLoginSession 生成随机 token，数据库只保存 token 哈希
func createLoginSession(ctx context.Context, user *dto.AdminUserResponse) (*dto.LoginResponse, error) {
	token, err := randomAdminToken()
	if err != nil {
		return nil, err
	}
	now := utils.NowUnix()
	session := &model.AdminSession{
		ID:        utils.NewUUIDv7(),
		UserID:    user.ID,
		TokenHash: hashAdminToken(token),
		ExpiresAt: now + adminSessionTTLSeconds,
		CreatedAt: now,
	}
	if err := dao.CreateAdminSession(ctx, session); err != nil {
		return nil, err
	}
	return &dto.LoginResponse{Token: token, User: *user}, nil
}

// validateAdminPassword 校验后台密码长度，前后端统一至少 6 位
func validateAdminPassword(password string) error {
	if len(password) < 6 {
		return fmt.Errorf("密码至少需要 6 位")
	}
	return nil
}

// hashAdminPassword 使用 bcrypt 存储管理员密码
func hashAdminPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// randomAdminToken 生成后台会话 token 原文，只返回给前端一次
func randomAdminToken() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// hashAdminToken 对 token 做 SHA-256 后入库，避免数据库泄漏原 token
func hashAdminToken(token string) string {
	sum := sha256.Sum256([]byte(strings.TrimSpace(token)))
	return base64.RawURLEncoding.EncodeToString(sum[:])
}

// normalizeEmail 统一邮箱大小写和首尾空白
func normalizeEmail(value string) string {
	return strings.ToLower(strings.TrimSpace(value))
}

// ensureCanDisableAdmin 防止停用或删除最后一个可用管理员
func ensureCanDisableAdmin(ctx context.Context) error {
	total, err := dao.CountActiveAdminUsers(ctx)
	if err != nil {
		return err
	}
	if total <= 1 {
		return fmt.Errorf("至少需要保留一个可用管理员")
	}
	return nil
}

// toAdminUserResponse 隐藏密码哈希，只返回前端需要的用户资料
func toAdminUserResponse(item model.AdminUser) dto.AdminUserResponse {
	return dto.AdminUserResponse{
		ID: item.ID, Email: item.Email, Username: item.Username, Role: item.Role, Active: item.Active,
		LastLoginAt: item.LastLoginAt, CreatedAt: item.CreatedAt,
	}
}
