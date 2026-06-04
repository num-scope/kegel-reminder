package dao

import (
	"context"
	"errors"

	"gorm.io/gorm"

	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/model"
)

// CreateAdminSession 创建后台登录会话
func CreateAdminSession(ctx context.Context, item *model.AdminSession) error {
	return database.DB.WithContext(ctx).Create(item).Error
}

// GetAdminSessionByTokenHash 通过 token 哈希查找后台会话
func GetAdminSessionByTokenHash(ctx context.Context, tokenHash string) (*model.AdminSession, error) {
	var item model.AdminSession
	if err := database.DB.WithContext(ctx).Where("token_hash = ?", tokenHash).First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	return &item, nil
}

// DeleteAdminSessionByTokenHash 删除指定 token 哈希对应的会话
func DeleteAdminSessionByTokenHash(ctx context.Context, tokenHash string) error {
	return database.DB.WithContext(ctx).Delete(&model.AdminSession{}, "token_hash = ?", tokenHash).Error
}

// DeleteAdminSessionsByUserID 删除某个用户的全部会话
func DeleteAdminSessionsByUserID(ctx context.Context, userID string) error {
	return database.DB.WithContext(ctx).Delete(&model.AdminSession{}, "user_id = ?", userID).Error
}

// DeleteExpiredAdminSessions 清理过期后台会话
func DeleteExpiredAdminSessions(ctx context.Context, now int64) error {
	return database.DB.WithContext(ctx).Delete(&model.AdminSession{}, "expires_at <= ?", now).Error
}
