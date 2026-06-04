package dao

import (
	"context"
	"errors"

	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/model"

	"gorm.io/gorm"
)

// SaveKeyRecord 保存密钥索引记录
func SaveKeyRecord(ctx context.Context, item *model.KeyRecord) error {
	return database.DB.WithContext(ctx).Save(item).Error
}

// GetKeyRecordByKeyID 通过密钥编号查找密钥记录
func GetKeyRecordByKeyID(ctx context.Context, keyID string) (*model.KeyRecord, error) {
	var item model.KeyRecord
	if err := database.DB.WithContext(ctx).Where("key_id = ?", keyID).First(&item).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, common.ErrNotFound
		}
		return nil, err
	}
	return &item, nil
}

// ListKeyRecords 返回所有密钥记录
func ListKeyRecords(ctx context.Context) ([]model.KeyRecord, error) {
	var items []model.KeyRecord
	if err := database.DB.WithContext(ctx).Order("created_at ASC").Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}
