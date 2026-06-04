package service

import (
	"context"

	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/internal/dto"
)

// Bootstrap 组装前端首次进入后台所需的基础数据
func Bootstrap(ctx context.Context, paths config.Paths) (*dto.BootstrapResponse, error) {
	if err := EnsureDefaultKey(ctx, paths); err != nil {
		return nil, err
	}
	keys, err := ListKeys(ctx, paths)
	if err != nil {
		return nil, err
	}
	records, err := ListRecentRecords(ctx, "", 50)
	if err != nil {
		return nil, err
	}
	return &dto.BootstrapResponse{Defaults: Defaults(), Paths: paths, Keys: *keys, Records: records}, nil
}
