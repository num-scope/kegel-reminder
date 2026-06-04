package v1

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/internal/service"
	"kegel-reminder/license-admin-server/pkg/response"
)

// Analytics 返回授权概览、趋势、密钥使用和到期风险数据
func Analytics(c *gin.Context) {
	data, err := service.GetAnalytics(c.Request.Context())
	if err != nil {
		response.Error(c, http.StatusBadRequest, err.Error())
		return
	}
	response.Success(c, data)
}
