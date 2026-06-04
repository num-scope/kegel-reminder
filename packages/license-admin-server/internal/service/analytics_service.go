package service

import (
	"context"

	"kegel-reminder/license-admin-server/internal/dao"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/utils"
)

// GetAnalytics 汇总概览页需要的授权规模、趋势、密钥使用和到期提醒
func GetAnalytics(ctx context.Context) (*dto.AnalyticsResponse, error) {
	now := utils.NowUnix()
	summary, err := dao.AnalyticsSummary(ctx, now, utils.MonthStartUnix())
	if err != nil {
		return nil, err
	}
	timeline, err := dao.Timeline(ctx, 30)
	if err != nil {
		return nil, err
	}
	keyUsage, err := dao.KeyUsage(ctx)
	if err != nil {
		return nil, err
	}
	expiring, err := dao.RecentExpiringRecords(ctx, now, 8)
	if err != nil {
		return nil, err
	}
	recent, err := dao.RecentRecords(ctx, 8)
	if err != nil {
		return nil, err
	}
	return &dto.AnalyticsResponse{
		Summary:       summary,
		Timeline:      timeline,
		KeyUsage:      keyUsage,
		Expiring:      toRecordResponses(expiring),
		RecentRecords: toRecordResponses(recent),
	}, nil
}
