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

func CountAdminUsers(ctx context.Context) (int64, error) {
	var total int64
	err := database.DB.WithContext(ctx).Model(&model.AdminUser{}).Count(&total).Error
	return total, err
}

func ListAdminUsers(ctx context.Context) ([]model.AdminUser, error) {
	var items []model.AdminUser
	if err := database.DB.WithContext(ctx).Order("created_at ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func CreateAdminUser(ctx context.Context, item *model.AdminUser) error {
	return database.DB.WithContext(ctx).Create(item).Error
}

func SaveAdminUser(ctx context.Context, item *model.AdminUser) error {
	return database.DB.WithContext(ctx).Save(item).Error
}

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

func DeleteAdminUser(ctx context.Context, id string) error {
	return database.DB.WithContext(ctx).Delete(&model.AdminUser{}, "id = ?", id).Error
}

func CountActiveAdminUsers(ctx context.Context) (int64, error) {
	var total int64
	err := database.DB.WithContext(ctx).Model(&model.AdminUser{}).Where("active = ?", true).Count(&total).Error
	return total, err
}
