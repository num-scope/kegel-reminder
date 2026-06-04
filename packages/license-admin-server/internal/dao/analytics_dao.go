package dao

import (
	"context"
	"time"

	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/model"
)

// AnalyticsSummary 统计概览页顶部指标
func AnalyticsSummary(ctx context.Context, now int64, monthStart int64) (dto.AnalyticsSummary, error) {
	var summary dto.AnalyticsSummary
	db := database.DB.WithContext(ctx).Model(&model.LicenseRecord{})
	if err := db.Count(&summary.Total).Error; err != nil {
		return summary, err
	}
	if err := db.Where("expires_at IS NULL").Count(&summary.Lifetime).Error; err != nil {
		return summary, err
	}
	if err := db.Where("expires_at IS NOT NULL").Count(&summary.Limited).Error; err != nil {
		return summary, err
	}
	if err := db.Where("expires_at IS NOT NULL AND expires_at <= ?", now).Count(&summary.Expired).Error; err != nil {
		return summary, err
	}
	if err := db.Where("expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ?", now, now+7*24*60*60).Count(&summary.ExpiringIn7Days).Error; err != nil {
		return summary, err
	}
	if err := db.Where("expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ?", now, now+30*24*60*60).Count(&summary.ExpiringIn30Days).Error; err != nil {
		return summary, err
	}
	if err := db.Where("created_at >= ?", monthStart).Count(&summary.CreatedThisMonth).Error; err != nil {
		return summary, err
	}
	return summary, nil
}

// KeyUsage 按密钥编号统计授权签发数量
func KeyUsage(ctx context.Context) ([]dto.KeyUsage, error) {
	items := make([]dto.KeyUsage, 0)
	err := database.DB.WithContext(ctx).Model(&model.LicenseRecord{}).
		Select("key_id as key_id, count(*) as count").
		Group("key_id").
		Order("count DESC").
		Scan(&items).Error
	return items, err
}

// RecentExpiringRecords 返回最近将要到期的授权记录
func RecentExpiringRecords(ctx context.Context, now int64, limit int) ([]model.LicenseRecord, error) {
	var items []model.LicenseRecord
	err := database.DB.WithContext(ctx).Where("expires_at IS NOT NULL AND expires_at > ?", now).
		Order("expires_at ASC").Limit(limit).Find(&items).Error
	return items, err
}

// RecentRecords 返回最近创建的授权记录
func RecentRecords(ctx context.Context, limit int) ([]model.LicenseRecord, error) {
	var items []model.LicenseRecord
	err := database.DB.WithContext(ctx).Order("created_at DESC").Limit(limit).Find(&items).Error
	return items, err
}

// Timeline 逐日统计最近一段时间的授权签发数量
func Timeline(ctx context.Context, days int) ([]dto.TimelinePoint, error) {
	if days <= 0 {
		days = 30
	}
	start := time.Now().AddDate(0, 0, -days+1)
	points := make([]dto.TimelinePoint, 0, days)
	for i := 0; i < days; i++ {
		day := time.Date(start.Year(), start.Month(), start.Day()+i, 0, 0, 0, 0, time.Local)
		next := day.AddDate(0, 0, 1)
		var count int64
		if err := database.DB.WithContext(ctx).Model(&model.LicenseRecord{}).Where("created_at >= ? AND created_at < ?", day.Unix(), next.Unix()).Count(&count).Error; err != nil {
			return nil, err
		}
		points = append(points, dto.TimelinePoint{Date: day.Format("2006-01-02"), Count: count})
	}
	return points, nil
}
