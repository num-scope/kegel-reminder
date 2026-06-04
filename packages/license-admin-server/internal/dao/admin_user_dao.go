package dao

import (
	"context"
	"errors"
	"strings"

	"gorm.io/gorm"

	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/model"
)

// CountAdminUsers 统计后台用户总数
func CountAdminUsers(ctx context.Context) (int64, error) {
	var total int64
	err := database.DB.WithContext(ctx).Model(&model.AdminUser{}).Count(&total).Error
	return total, err
}

// ListAdminUsers 按创建时间返回后台用户列表
func ListAdminUsers(ctx context.Context) ([]model.AdminUser, error) {
	var items []model.AdminUser
	if err := database.DB.WithContext(ctx).Order("created_at ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

// CreateAdminUser 新建后台用户
func CreateAdminUser(ctx context.Context, item *model.AdminUser) error {
	return database.DB.WithContext(ctx).Create(item).Error
}

// SaveAdminUser 保存后台用户完整模型
func SaveAdminUser(ctx context.Context, item *model.AdminUser) error {
	return database.DB.WithContext(ctx).Save(item).Error
}

// GetAdminUserByID 通过 ID 查找后台用户
func GetAdminUserByID(ctx context.Context, id string) (*model.AdminUser, error) {
	var item model.AdminUser
	if err := database.DB.WithContext(ctx).Where("id = ?", id).First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	return &item, nil
}

// GetAdminUserByEmail 通过归一化邮箱查找后台用户
func GetAdminUserByEmail(ctx context.Context, email string) (*model.AdminUser, error) {
	var item model.AdminUser
	email = strings.TrimSpace(strings.ToLower(email))
	if err := database.DB.WithContext(ctx).Where("email = ?", email).First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	return &item, nil
}

// DeleteAdminUser 删除后台用户
func DeleteAdminUser(ctx context.Context, id string) error {
	return database.DB.WithContext(ctx).Delete(&model.AdminUser{}, "id = ?", id).Error
}

// CountActiveAdminUsers 统计仍可登录的后台用户数量
func CountActiveAdminUsers(ctx context.Context) (int64, error) {
	var total int64
	err := database.DB.WithContext(ctx).Model(&model.AdminUser{}).Where("active = ?", true).Count(&total).Error
	return total, err
}
