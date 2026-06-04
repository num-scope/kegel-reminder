package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/middleware"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

// AuthStatus 返回初始化状态和当前 token 对应的登录用户
func AuthStatus(c *gin.Context) {
	data, err := service.AuthStatus(c.Request.Context(), middleware.AdminToken(c))
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

// SetupAdmin 首次创建管理员账号并签发登录 token
func SetupAdmin(c *gin.Context) {
	var req dto.SetupAdminRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	data, err := service.SetupAdmin(c.Request.Context(), req)
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

// LoginAdmin 校验邮箱密码并签发登录 token
func LoginAdmin(c *gin.Context) {
	var req dto.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	data, err := service.LoginAdmin(c.Request.Context(), req)
	if err != nil {
		response.Error(c, http.StatusUnauthorized, err.Error())
		return
	}
	response.Success(c, data)
}

// LogoutAdmin 删除当前 token 对应的后台会话
func LogoutAdmin(c *gin.Context) {
	if err := service.LogoutAdmin(c.Request.Context(), middleware.AdminToken(c)); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, gin.H{"ok": true})
}
