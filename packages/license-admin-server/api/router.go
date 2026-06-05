package api

import (
	"net/http"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/api/v1"
	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/internal/middleware"
)

// NewRouter 创建授权后台 API 和静态前端共用的 Gin 路由
func NewRouter(cfg config.Config) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(middleware.RequestLogger(), gin.Recovery(), middleware.CORS(cfg.WebOrigin))

	registerAPI(r, cfg)

	registerStatic(r, cfg.Paths.FrontendDist)
	return r
}

// registerAPI 统一注册 API 路由，受保护接口只允许登录后访问
func registerAPI(r *gin.Engine, cfg config.Config) {
	apiGroup := r.Group("/api")
	apiGroup.GET("/health", v1.Health)
	apiGroup.GET("/auth/status", v1.AuthStatus)
	apiGroup.POST("/auth/setup", v1.SetupAdmin)
	apiGroup.POST("/auth/login", v1.LoginAdmin)

	protected := apiGroup.Group("")
	protected.Use(middleware.AdminAuth())
	protected.POST("/auth/logout", v1.LogoutAdmin)
	protected.GET("/bootstrap", v1.Bootstrap(cfg.Paths))
	protected.GET("/defaults", v1.Defaults)
	protected.POST("/licenses", v1.CreateLicense(cfg.Paths))
	protected.GET("/records", v1.ListRecords)
	protected.GET("/keys", v1.ListKeys(cfg.Paths))
	protected.POST("/keys", v1.CreateKey(cfg.Paths))
	protected.GET("/analytics", v1.Analytics)
	protected.GET("/users", v1.ListAdminUsers)
	protected.POST("/users", v1.CreateAdminUser)
	protected.PATCH("/users/:id", v1.UpdateAdminUser)
	protected.POST("/users/:id/reset-password", v1.ResetAdminUserPassword)
	protected.DELETE("/users/:id", v1.DeleteAdminUser)
}

// registerStatic 挂载前端构建产物，未构建时返回明确提示
func registerStatic(r *gin.Engine, dist string) {
	assets := filepath.Join(dist, "assets")
	if _, err := os.Stat(assets); err == nil {
		r.Static("/assets", assets)
	}
	r.NoRoute(func(c *gin.Context) {
		indexPath := filepath.Join(dist, "index.html")
		if _, err := os.Stat(indexPath); err != nil {
			c.String(http.StatusNotFound, "授权后台前端未构建，开发时请运行 pnpm license:admin:web")
			return
		}
		c.File(indexPath)
	})
}
