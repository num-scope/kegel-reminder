package middleware

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/pkg/logger"
)

// RequestLogger 使用固定列格式记录 HTTP 请求结果
func RequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		if c.Request.Method == http.MethodOptions {
			return
		}
		logger.HTTPRequest(
			c.ClientIP(),
			c.Request.Method,
			c.Writer.Status(),
			c.Request.URL.Path,
			time.Since(start),
			c.Errors.String(),
		)
	}
}
