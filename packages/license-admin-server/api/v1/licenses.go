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

func Defaults(c *gin.Context) {
	response.Success(c, service.Defaults())
}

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
