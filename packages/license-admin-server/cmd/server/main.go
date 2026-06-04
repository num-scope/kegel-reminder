package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"time"

	"kegel-reminder/license-admin-server/api"
	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/database"
	"kegel-reminder/license-admin-server/internal/service"
)

// main 启动授权后台 API，初始化配置、数据库、迁移和默认密钥
func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}
	if err := database.Init(cfg.Paths.DatabasePath); err != nil {
		log.Fatal(err)
	}
	if err := database.Migrate(); err != nil {
		log.Fatal(err)
	}
	if _, err := service.Bootstrap(context.Background(), cfg.Paths); err != nil {
		log.Fatal(err)
	}

	r := api.NewRouter(cfg)
	addr := fmt.Sprintf("%s:%d", cfg.APIBind, cfg.APIPort)
	fmt.Printf("License Admin API: http://%s\n", addr)

	server := &http.Server{Addr: addr, Handler: r, ReadHeaderTimeout: 5 * time.Second}
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		log.Fatal(err)
	}
}
