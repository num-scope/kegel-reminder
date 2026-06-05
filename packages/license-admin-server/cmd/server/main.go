package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"go.uber.org/zap"

	"kegel-reminder/license-admin-server/api"
	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/logger"
)

// main 启动授权后台 API，初始化配置、数据库、迁移和默认密钥
func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	if err := logger.Init(cfg.LogLevel); err != nil {
		log.Fatal(err)
	}
	defer logger.Sync()

	if err := database.Init(cfg.Paths.DatabasePath, cfg.GormLogLevel); err != nil {
		logger.Fatal("database init failed", zap.Error(err))
	}
	if err := database.Migrate(); err != nil {
		logger.Fatal("database migrate failed", zap.Error(err))
	}
	if _, err := service.Bootstrap(context.Background(), cfg.Paths); err != nil {
		logger.Fatal("bootstrap failed", zap.Error(err))
	}

	r := api.NewRouter(cfg)
	addr := fmt.Sprintf("%s:%d", cfg.APIBind, cfg.APIPort)
	logger.Info("license admin api started", zap.String("addr", "http://"+addr))

	server := &http.Server{Addr: addr, Handler: r, ReadHeaderTimeout: 5 * time.Second}
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		logger.Fatal("http server stopped unexpectedly", zap.Error(err))
	}
}
