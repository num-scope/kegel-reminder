package service

import (
	"context"
	"math"

	"kegel-reminder/license-admin-server/internal/dao"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/model"
)

// ListRecentRecords 返回最近授权记录，用于启动数据和概览卡片
func ListRecentRecords(ctx context.Context, query string, limit int) ([]dto.RecordResponse, error) {
	items, err := dao.ListLicenseRecords(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	return toRecordResponses(items), nil
}

// ListRecords 按搜索条件分页返回授权记录，并限制最大 pageSize
func ListRecords(ctx context.Context, req dto.RecordQuery) (*dto.RecordsResponse, error) {
	page := req.Page
	if page <= 0 {
		page = 1
	}
	pageSize := req.PageSize
	if pageSize <= 0 {
		pageSize = 20
	}
	if pageSize > 100 {
		pageSize = 100
	}
	items, total, err := dao.ListLicenseRecordsPage(ctx, req.Q, page, pageSize)
	if err != nil {
		return nil, err
	}
	totalPages := 0
	if total > 0 {
		totalPages = int(math.Ceil(float64(total) / float64(pageSize)))
	}
	return &dto.RecordsResponse{
		Records:    toRecordResponses(items),
		Total:      total,
		Page:       page,
		PageSize:   pageSize,
		TotalPages: totalPages,
	}, nil
}

// toRecordResponse 将数据库模型转换为前端响应结构
func toRecordResponse(item model.LicenseRecord) dto.RecordResponse {
	return dto.RecordResponse{
		ID:          item.ID,
		LicenseID:   item.LicenseID,
		KeyID:       item.KeyID,
		Email:       item.Email,
		MachineCode: item.MachineCode,
		Plan:        item.Plan,
		IssuedAt:    item.IssuedAt,
		ExpiresAt:   item.ExpiresAt,
		LicenseKey:  item.LicenseKey,
		Note:        item.Note,
		CreatedAt:   item.CreatedAt,
	}
}

// toRecordResponses 批量转换授权记录响应
func toRecordResponses(items []model.LicenseRecord) []dto.RecordResponse {
	list := make([]dto.RecordResponse, 0, len(items))
	for _, item := range items {
		list = append(list, toRecordResponse(item))
	}
	return list
}
