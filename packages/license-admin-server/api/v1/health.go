package v1

import (
	"github.com/gin-gonic/gin"

	"kegel-reminder/license-admin-server/pkg/response"
)

func Health(c *gin.Context) {
	response.Success(c, gin.H{"ok": true})
}
