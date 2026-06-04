package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/config"
	"kegel-reminder/license-admin-server/internal/common"
	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

// Bootstrap 返回后台启动所需的默认值、密钥和最近授权记录
func Bootstrap(paths config.Paths) gin.HandlerFunc {
	return func(c *gin.Context) {
		data, err := service.Bootstrap(c.Request.Context(), paths)
		if err != nil {
			response.Error(c, http.StatusBadRequest, err.Error())
			return
		}
		response.Success(c, data)
	}
}

// Defaults 返回下一份授权预览编号和默认签名密钥
func Defaults(c *gin.Context) {
	response.Success(c, service.Defaults())
}

// CreateLicense 根据客户信息和机器码签发 License Key
func CreateLicense(paths config.Paths) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req dto.LicenseRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			response.Error(c, http.StatusBadRequest, common.ErrInvalidRequestBody.Error())
			return
		}
		data, err := service.CreateLicense(c.Request.Context(), paths, req)
		if err != nil {
			response.Error(c, http.StatusBadRequest, err.Error())
			return
		}
		response.Success(c, data)
	}
}
