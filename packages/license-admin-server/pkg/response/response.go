package response

import "github.com/gin-gonic/gin"

type Envelope struct {
	Code    int         `json:"code"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

// Success 返回统一成功响应
func Success(c *gin.Context, data interface{}) {
	c.JSON(200, Envelope{Code: 0, Message: "ok", Data: data})
}

// Error 返回统一错误响应，并保留 HTTP 状态码
func Error(c *gin.Context, status int, message string) {
	c.JSON(status, Envelope{Code: status, Message: message})
}
