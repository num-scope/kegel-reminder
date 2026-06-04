package v1

import (
	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/pkg/response"
)

// Health 返回授权后台服务健康状态
func Health(c *gin.Context) {
	response.Success(c, gin.H{"ok": true})
}
