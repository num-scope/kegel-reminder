package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

const adminUserContextKey = "adminUser"

// AdminAuth 校验 X-License-Admin-Token 请求头并注入当前用户
func AdminAuth() gin.HandlerFunc {
	return func(c *gin.Context) {
		profile, err := service.ValidateAdminSession(c.Request.Context(), AdminToken(c))
		if err != nil {
			response.Error(c, http.StatusUnauthorized, "请先登录授权后台")
			c.Abort()
			return
		}
		c.Set(adminUserContextKey, profile)
		c.Next()
	}
}

// AdminToken 只从请求头读取后台 token，避免 URL 或 Cookie 泄漏
func AdminToken(c *gin.Context) string {
	return strings.TrimSpace(c.GetHeader("X-License-Admin-Token"))
}

// CurrentAdminUser 从 Gin 上下文读取已通过鉴权的用户
func CurrentAdminUser(c *gin.Context) (*dto.AdminUserResponse, bool) {
	value, ok := c.Get(adminUserContextKey)
	if !ok {
		return nil, false
	}
	profile, ok := value.(*dto.AdminUserResponse)
	return profile, ok
}
