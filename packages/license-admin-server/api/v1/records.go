package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/dto"
	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

// ListRecords 分页查询授权记录
func ListRecords(c *gin.Context) {
	var req dto.RecordQuery
	if err := c.ShouldBindQuery(&req); err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	data, err := service.ListRecords(c.Request.Context(), req)
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}
