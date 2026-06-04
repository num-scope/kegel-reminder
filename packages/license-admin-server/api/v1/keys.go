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

func ListKeys(paths config.Paths) gin.HandlerFunc {
	return func(c *gin.Context) {
		data, err := service.ListKeys(c.Request.Context(), paths)
		if err != nil {
			response.Error(c, http.StatusBadRequest, err.Error())
			return
		}
		response.Success(c, data)
	}
}

func CreateKey(paths config.Paths) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req dto.KeyCreateRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			response.Error(c, http.StatusBadRequest, common.ErrInvalidRequestBody.Error())
			return
		}
		data, err := service.CreateKey(c.Request.Context(), paths, req)
		if err != nil {
			response.Error(c, http.StatusBadRequest, err.Error())
			return
		}
		response.Success(c, data)
	}
}
