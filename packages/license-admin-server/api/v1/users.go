package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

func ListAdminUsers(c *gin.Context) {
	data, err := service.ListAdminUsers(c.Request.Context())
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}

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
