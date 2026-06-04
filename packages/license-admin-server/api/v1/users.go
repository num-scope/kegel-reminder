package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

// ListAdminUsers 返回可登录授权后台的用户列表
func ListAdminUsers(c *gin.Context) {
	data, err := service.ListAdminUsers(c.Request.Context())
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

// CreateAdminUser 创建后台用户
func CreateAdminUser(c *gin.Context) {
	var req dto.CreateAdminUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidRequestBody.Error())
		return
	}
	data, err := service.CreateAdminUser(c.Request.Context(), req)
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

// UpdateAdminUser 更新后台用户资料或启停状态
func UpdateAdminUser(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidParam.Error())
		return
	}
	var req dto.UpdateAdminUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidRequestBody.Error())
		return
	}
	data, err := service.UpdateAdminUser(c.Request.Context(), id, req)
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

// ResetAdminUserPassword 重置后台用户密码
func ResetAdminUserPassword(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidParam.Error())
		return
	}
	var req dto.ResetAdminUserPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidRequestBody.Error())
		return
	}
	if err := service.ResetAdminUserPassword(c.Request.Context(), id, req); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, gin.H{"ok": true})
}

// DeleteAdminUser 删除后台用户并清理会话
func DeleteAdminUser(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		response.Error(c, http.StatusBadRequest, common.ErrInvalidParam.Error())
		return
	}
	if err := service.DeleteAdminUser(c.Request.Context(), id); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, gin.H{"ok": true})
}
