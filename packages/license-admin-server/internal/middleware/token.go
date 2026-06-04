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

func AdminToken(c *gin.Context) string {
	return strings.TrimSpace(c.GetHeader("X-License-Admin-Token"))
}

func CurrentAdminUser(c *gin.Context) (*dto.AdminUserResponse, bool) {
	value, ok := c.Get(adminUserContextKey)
	if !ok {
		return nil, false
	}
	profile, ok := value.(*dto.AdminUserResponse)
	return profile, ok
}
