package dao

import (
	"context"
	"strings"

	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/model"

	"gorm.io/gorm"
)

func CreateLicenseRecord(ctx context.Context, item *model.LicenseRecord) error {
	return database.DB.WithContext(ctx).Create(item).Error
}

func UpsertLicenseRecord(ctx context.Context, item *model.LicenseRecord) error {
	return database.DB.WithContext(ctx).Save(item).Error
}

func ListLicenseRecords(ctx context.Context, query string, limit int) ([]model.LicenseRecord, error) {
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	tx := applyLicenseRecordQuery(database.DB.WithContext(ctx).Model(&model.LicenseRecord{}), query)
	var items []model.LicenseRecord
	if err := tx.Order("created_at DESC").Limit(limit).Find(&items).Error; err != nil {
		return nil, err
	}
	return items, nil
}

func ListLicenseRecordsPage(
	ctx context.Context,
	query string,
	page int,
	pageSize int,
) ([]model.LicenseRecord, int64, error) {
	if page <= 0 {
		page = 1
	}
	if pageSize <= 0 {
		pageSize = 20
	}
	tx := applyLicenseRecordQuery(database.DB.WithContext(ctx).Model(&model.LicenseRecord{}), query)
	var total int64
	if err := tx.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var items []model.LicenseRecord
	offset := (page - 1) * pageSize
	if err := tx.Order("created_at DESC").Offset(offset).Limit(pageSize).Find(&items).Error; err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

func applyLicenseRecordQuery(tx *gorm.DB, query string) *gorm.DB {
	q := strings.TrimSpace(strings.ToLower(query))
	if q == "" {
		return tx
	}
	like := "%" + q + "%"
	return tx.Where(
		"lower(email) LIKE ? OR lower(machine_code) LIKE ? OR lower(license_id) LIKE ? OR lower(key_id) LIKE ? OR lower(note) LIKE ?",
		like, like, like, like, like,
	)
}

func CountLicenseRecords(ctx context.Context) (int64, error) {
	var total int64
	err := database.DB.WithContext(ctx).Model(&model.LicenseRecord{}).Count(&total).Error
	return total, err
}

func GetLicenseRecordByLicenseID(ctx context.Context, licenseID string) (*model.LicenseRecord, error) {
	var item model.LicenseRecord
	if err := database.DB.WithContext(ctx).Where("license_id = ?", licenseID).First(&item).Error; err != nil {
		return nil, err
	}
	return &item, nil
}
